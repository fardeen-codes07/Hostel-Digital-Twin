import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, join, resolve } from 'node:path';

const root = resolve('test-artifacts/source-models');
const mime = { '.glb': 'model/gltf-binary', '.png': 'image/png' };
const server = createServer((request, response) => {
  const name = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname).replace(/^\/+/, '');
  if (name === 'health') { response.writeHead(200).end('ok'); return; }
  if (!name || basename(name) !== name) { response.writeHead(404).end(); return; }
  const file = join(root, name);
  if (!existsSync(file)) { response.writeHead(404).end(); return; }
  response.writeHead(200, { 'Content-Type': mime[file.slice(file.lastIndexOf('.'))] ?? 'application/octet-stream', 'Content-Length': statSync(file).size, 'Cache-Control': 'no-store' });
  createReadStream(file).pipe(response);
});
server.listen(4174, '127.0.0.1', () => console.log('Source comparison assets ready on http://127.0.0.1:4174'));
