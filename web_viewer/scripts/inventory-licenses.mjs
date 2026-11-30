import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = join(process.cwd(), 'node_modules');
const packages = new Map();

async function scanModules(directory) {
  let entries;
  try { entries = await readdir(directory, { withFileTypes: true }); }
  catch { return; }
  for (const entry of entries) {
    if (entry.name === '.bin' || !entry.isDirectory()) continue;
    const path = join(directory, entry.name);
    if (entry.name.startsWith('@')) {
      let scoped;
      try { scoped = await readdir(path, { withFileTypes: true }); } catch { continue; }
      for (const child of scoped) if (child.isDirectory()) await inspectPackage(join(path, child.name));
    } else {
      await inspectPackage(path);
    }
  }
}

async function inspectPackage(directory) {
  let metadata;
  try { metadata = JSON.parse(await readFile(join(directory, 'package.json'), 'utf8')); }
  catch { return; }
  const name = metadata.name ?? directory.split(/[\\/]/).at(-1);
  const version = metadata.version ?? 'unknown';
  let license = typeof metadata.license === 'string' ? metadata.license : metadata.license?.type;
  let licenseSource = license ? 'package.json' : 'UNSPECIFIED';
  if (!license) {
    for (const file of ['LICENSE', 'LICENSE.md', 'LICENCE', 'LICENCE.md']) {
      try {
        const text = await readFile(join(directory, file), 'utf8');
        if (/^MIT License\b/i.test(text)) { license = 'MIT'; licenseSource = file; break; }
        if (/^Apache License\s*\nVersion 2\.0/i.test(text)) { license = 'Apache-2.0'; licenseSource = file; break; }
      } catch { /* try another conventional license filename */ }
    }
  }
  packages.set(`${name}@${version}`, { name, version, license: license ?? 'UNSPECIFIED', licenseSource });
  await scanModules(join(directory, 'node_modules'));
}

await scanModules(root);
const rows = [...packages.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
console.log(`# Installed dependency license metadata\n\nGenerated from package metadata and conventional license files under \`web_viewer/node_modules\`. This is an inventory aid, not legal review. A package with \`UNSPECIFIED\` needs manual license verification before redistribution.\n\nPackages found: ${rows.length}.\n\n| Package | Version | License | Evidence |\n|---|---:|---|---|`);
for (const row of rows) console.log(`| \`${row.name}\` | \`${row.version}\` | ${row.license.replaceAll('|', '\\|')} | ${row.licenseSource} |`);
