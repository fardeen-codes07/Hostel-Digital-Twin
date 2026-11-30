import { spawn } from 'node:child_process';

const cwd = process.cwd();
const servers = [];

function start(args, label) {
  const child = spawn(process.execPath, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk.toString(); process.stdout.write(chunk); });
  child.stderr.on('data', chunk => { output += chunk.toString(); process.stderr.write(chunk); });
  child.outputText = () => output;
  child.label = label;
  servers.push(child);
  return child;
}

function waitFor(child, pattern, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${child.label} did not become ready: ${child.outputText()}`)), timeoutMs);
    const check = () => {
      if (pattern.test(child.outputText())) { clearTimeout(timer); resolve(); }
    };
    child.stdout.on('data', check);
    child.stderr.on('data', check);
    child.once('exit', code => { clearTimeout(timer); if (code !== 0) reject(new Error(`${child.label} exited with code ${code}: ${child.outputText()}`)); });
    check();
  });
}

async function stopServers() {
  for (const child of servers.reverse()) if (child.exitCode === null) child.kill();
  await Promise.all(servers.map(child => child.exitCode !== null ? Promise.resolve() : new Promise(resolve => child.once('exit', resolve))));
}

let testExitCode = 1;
try {
  const preview = start(['node_modules/vite/bin/vite.js', 'preview', '--configLoader', 'native', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], 'Production preview');
  const sources = start(['tests/source-assets-server.mjs'], 'Source comparison server');
  await Promise.all([waitFor(preview, /http:\/\/127\.0\.0\.1:4173\//, 30_000), waitFor(sources, /Source comparison assets ready/, 10_000)]);
  const runner = spawn(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
  testExitCode = await new Promise((resolve, reject) => {
    runner.once('error', reject);
    runner.once('exit', code => resolve(code ?? 1));
  });
} catch (error) {
  console.error(error);
} finally {
  await stopServers();
}
process.exitCode = testExitCode;
