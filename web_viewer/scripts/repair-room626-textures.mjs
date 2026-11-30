import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const viewerDir = path.resolve(scriptDir, '..');
const projectDir = path.resolve(viewerDir, '..');
const sourceDir = path.join(projectDir, 'reconstruction_batch_clean', 'floor_6_room_626');
const plyPath = path.join(sourceDir, 'room626_virtual_test.ply');
const outputPath = path.join(viewerDir, 'test-artifacts', 'floor_6_room_626_uv-repair-test.glb');

if (!fs.existsSync(plyPath)) throw new Error(`Textured source PLY is missing: ${plyPath}`);
if (fs.existsSync(outputPath)) throw new Error(`Refusing to overwrite test output: ${outputPath}`);
fs.mkdirSync(path.dirname(outputPath), { recursive: true });

const ply = fs.readFileSync(plyPath);
const headerEndToken = Buffer.from('end_header');
const headerStart = ply.indexOf(headerEndToken);
if (headerStart < 0) throw new Error('PLY header has no end_header marker');
const dataStart = headerStart + headerEndToken.length + (ply[headerStart + headerEndToken.length] === 13 ? 2 : 1);
const header = ply.subarray(0, headerStart).toString('ascii');
if (!/^format binary_little_endian 1\.0$/m.test(header)) throw new Error('Expected binary little endian PLY');
const vertexCount = Number(header.match(/^element vertex (\d+)$/m)?.[1]);
const faceCount = Number(header.match(/^element face (\d+)$/m)?.[1]);
const textureName = header.match(/^comment TextureFile (.+)$/m)?.[1]?.trim();
if (!vertexCount || !faceCount || !textureName) throw new Error('PLY is missing vertex, face, or texture declarations');
if (!/^property float32 [xyz]$/m.test(header) || !/^property list uint8 uint32 vertex_indices$/m.test(header) || !/^property list uint8 float32 texcoord$/m.test(header)) {
  throw new Error('PLY vertex/face schema differs from the expected OpenMVS textured mesh');
}
const texturePath = path.join(sourceDir, textureName);
if (!fs.existsSync(texturePath)) throw new Error(`PLY texture atlas is missing: ${texturePath}`);
const texture = fs.readFileSync(texturePath);
if (texture.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('Expected the source atlas to be a PNG');

const vertices = new Float32Array(vertexCount * 3);
const normalSums = new Float64Array(vertexCount * 3);
const faceRecords = [];
const minPosition = [Infinity, Infinity, Infinity];
const maxPosition = [-Infinity, -Infinity, -Infinity];
let offset = dataStart;
for (let vertex = 0; vertex < vertexCount; vertex += 1) {
  const x = ply.readFloatLE(offset);
  const y = ply.readFloatLE(offset + 4);
  const z = ply.readFloatLE(offset + 8);
  offset += 12;
  const base = vertex * 3;
  vertices[base] = x;
  vertices[base + 1] = z;
  vertices[base + 2] = -y;
  for (let axis = 0; axis < 3; axis += 1) {
    minPosition[axis] = Math.min(minPosition[axis], vertices[base + axis]);
    maxPosition[axis] = Math.max(maxPosition[axis], vertices[base + axis]);
  }
}

let nonTriangles = 0;
let malformedUVs = 0;
const minUV = [Infinity, Infinity];
const maxUV = [-Infinity, -Infinity];
for (let faceIndex = 0; faceIndex < faceCount; faceIndex += 1) {
  const indexCount = ply.readUInt8(offset++);
  const indices = [];
  for (let corner = 0; corner < indexCount; corner += 1) {
    indices.push(ply.readUInt32LE(offset));
    offset += 4;
  }
  const uvFloatCount = ply.readUInt8(offset++);
  const uv = [];
  for (let component = 0; component < uvFloatCount; component += 1) {
    const value = ply.readFloatLE(offset);
    offset += 4;
    uv.push(value);
  }
  if (indexCount !== 3 || uvFloatCount !== 6) {
    nonTriangles += 1;
    continue;
  }
  if (indices.some((index) => index >= vertexCount) || uv.some((value) => !Number.isFinite(value) || value < -0.001 || value > 1.001)) {
    malformedUVs += 1;
    continue;
  }
  for (let corner = 0; corner < 3; corner += 1) {
    for (let component = 0; component < 2; component += 1) {
      const value = uv[corner * 2 + component];
      minUV[component] = Math.min(minUV[component], value);
      maxUV[component] = Math.max(maxUV[component], value);
    }
  }
  const [ia, ib, ic] = indices;
  const ax = vertices[ia * 3]; const ay = vertices[ia * 3 + 1]; const az = vertices[ia * 3 + 2];
  const abx = vertices[ib * 3] - ax; const aby = vertices[ib * 3 + 1] - ay; const abz = vertices[ib * 3 + 2] - az;
  const acx = vertices[ic * 3] - ax; const acy = vertices[ic * 3 + 1] - ay; const acz = vertices[ic * 3 + 2] - az;
  const nx = aby * acz - abz * acy; const ny = abz * acx - abx * acz; const nz = abx * acy - aby * acx;
  for (const index of indices) {
    normalSums[index * 3] += nx;
    normalSums[index * 3 + 1] += ny;
    normalSums[index * 3 + 2] += nz;
  }
  faceRecords.push({ indices, uv });
}
if (offset !== ply.length) throw new Error(`PLY parser stopped at ${offset}; file length is ${ply.length}`);
if (nonTriangles || malformedUVs || faceRecords.length !== faceCount) {
  throw new Error(`Refusing incomplete UV export: non-triangles=${nonTriangles}, malformed UV/faces=${malformedUVs}, accepted=${faceRecords.length}/${faceCount}`);
}

const expandedVertexCount = faceCount * 3;
const positionData = Buffer.allocUnsafe(expandedVertexCount * 3 * 4);
const normalData = Buffer.allocUnsafe(expandedVertexCount * 3 * 4);
const uvData = Buffer.allocUnsafe(expandedVertexCount * 2 * 4);
let pOffset = 0;
let nOffset = 0;
let uvOffset = 0;
for (const { indices, uv } of faceRecords) {
  for (let corner = 0; corner < 3; corner += 1) {
    const vertexIndex = indices[corner];
    const vertexBase = vertexIndex * 3;
    for (let axis = 0; axis < 3; axis += 1) {
      positionData.writeFloatLE(vertices[vertexBase + axis], pOffset);
      pOffset += 4;
    }
    const nx = normalSums[vertexBase]; const ny = normalSums[vertexBase + 1]; const nz = normalSums[vertexBase + 2];
    const normalLength = Math.hypot(nx, ny, nz) || 1;
    normalData.writeFloatLE(nx / normalLength, nOffset); nOffset += 4;
    normalData.writeFloatLE(ny / normalLength, nOffset); nOffset += 4;
    normalData.writeFloatLE(nz / normalLength, nOffset); nOffset += 4;
    uvData.writeFloatLE(uv[corner * 2], uvOffset); uvOffset += 4;
    uvData.writeFloatLE(uv[corner * 2 + 1], uvOffset); uvOffset += 4;
  }
}

function pad4(buffer, fill = 0) {
  const padding = (4 - buffer.length % 4) % 4;
  return padding ? Buffer.concat([buffer, Buffer.alloc(padding, fill)]) : buffer;
}
const positions = pad4(positionData);
const normals = pad4(normalData);
const uvs = pad4(uvData);
const image = pad4(texture);
const views = [];
let binaryLength = 0;
for (const [data, target] of [[positions, 34962], [normals, 34962], [uvs, 34962], [image, undefined]]) {
  views.push({ buffer: 0, byteOffset: binaryLength, byteLength: data.length, ...(target ? { target } : {}) });
  binaryLength += data.length;
}
const binary = Buffer.concat([positions, normals, uvs, image]);
const json = {
  asset: { version: '2.0', generator: 'Hostel Digital Twin textured PLY test re-export' },
  extensionsUsed: ['KHR_materials_unlit'],
  extensionsRequired: ['KHR_materials_unlit'],
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: 'room626_virtual_test' }],
  meshes: [{ name: 'Room 626 photographic reconstruction', primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, material: 0, mode: 4 }] }],
  materials: [{ name: 'Room 626 original OpenMVS photo atlas', doubleSided: true, extensions: { KHR_materials_unlit: {} }, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], baseColorTexture: { index: 0, texCoord: 0 }, metallicFactor: 0, roughnessFactor: 1 } }],
  textures: [{ sampler: 0, source: 0 }],
  samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
  images: [{ bufferView: 3, mimeType: 'image/png', name: path.basename(texturePath) }],
  bufferViews: views,
  accessors: [
    { bufferView: 0, componentType: 5126, count: expandedVertexCount, type: 'VEC3', min: minPosition, max: maxPosition },
    { bufferView: 1, componentType: 5126, count: expandedVertexCount, type: 'VEC3' },
    { bufferView: 2, componentType: 5126, count: expandedVertexCount, type: 'VEC2', min: minUV, max: maxUV },
  ],
  buffers: [{ byteLength: binaryLength }],
};
const jsonChunk = pad4(Buffer.from(JSON.stringify(json)), 0x20);
const binaryChunk = pad4(binary);
const totalLength = 12 + 8 + jsonChunk.length + 8 + binaryChunk.length;
const glb = Buffer.allocUnsafe(totalLength);
glb.writeUInt32LE(0x46546c67, 0);
glb.writeUInt32LE(2, 4);
glb.writeUInt32LE(totalLength, 8);
glb.writeUInt32LE(jsonChunk.length, 12);
glb.writeUInt32LE(0x4e4f534a, 16);
jsonChunk.copy(glb, 20);
const binHeader = 20 + jsonChunk.length;
glb.writeUInt32LE(binaryChunk.length, binHeader);
glb.writeUInt32LE(0x004e4942, binHeader + 4);
binaryChunk.copy(glb, binHeader + 8);
fs.writeFileSync(outputPath, glb, { flag: 'wx' });
console.log(JSON.stringify({ outputPath, sourcePly: plyPath, sourceTexture: texturePath, vertexCount, faceCount, expandedVertexCount, textureBytes: texture.length, minPosition, maxPosition, minUV, maxUV, outputBytes: glb.length }, null, 2));
