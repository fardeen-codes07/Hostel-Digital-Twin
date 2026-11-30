import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const viewerDir = path.resolve(scriptDir, '..');
const projectDir = path.resolve(viewerDir, '..');
const testOutputDir = path.join(viewerDir, 'test-artifacts', 'color-clouds-aligned-test');
const spaces = [
  ['room-626', 'floor_6_room_626'],
  ['corridor-626', 'floor_6_corridor_626'],
  ['room-822', 'floor_8_room_822'],
  ['corridor-822', 'floor_8_corridor_822'],
  ['yoga-hall', 'floor_15_yoga_hall'],
  ['yoga-corridor', 'floor_15_yoga_hall_corridor'],
  ['lift', 'lift'],
];

const scalarBytes = { int8: 1, uint8: 1, char: 1, uchar: 1, int16: 2, uint16: 2, short: 2, ushort: 2, int32: 4, uint32: 4, float32: 4, float: 4, double: 8, float64: 8 };
const readScalar = (buffer, offset, type) => {
  switch (type) {
    case 'int8': case 'char': return buffer.readInt8(offset);
    case 'uint8': case 'uchar': return buffer.readUInt8(offset);
    case 'int16': case 'short': return buffer.readInt16LE(offset);
    case 'uint16': case 'ushort': return buffer.readUInt16LE(offset);
    case 'int32': return buffer.readInt32LE(offset);
    case 'uint32': return buffer.readUInt32LE(offset);
    case 'float32': case 'float': return buffer.readFloatLE(offset);
    case 'double': case 'float64': return buffer.readDoubleLE(offset);
    default: throw new Error(`Unsupported PLY scalar type: ${type}`);
  }
};
const srgbToLinearByte = value => Math.round(255 * (value / 255 <= 0.04045 ? (value / 255) / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
function pad4(buffer, fill = 0) {
  const padding = (4 - buffer.length % 4) % 4;
  return padding ? Buffer.concat([buffer, Buffer.alloc(padding, fill)]) : buffer;
}

function exportCloud(spaceId, folderName) {
  const sourceDir = path.join(projectDir, 'reconstruction_batch_clean', folderName);
  const preferred = path.join(sourceDir, 'scene_dense.ply');
  const plyPath = fs.existsSync(preferred) ? preferred : path.join(sourceDir, 'scene_fixed_dense.ply');
  const outputPath = path.join(testOutputDir, `${spaceId}.glb`);
  if (!fs.existsSync(plyPath)) throw new Error(`Dense point cloud not found for ${spaceId}`);
  if (fs.existsSync(outputPath)) throw new Error(`Refusing to overwrite test output: ${outputPath}`);

  const ply = fs.readFileSync(plyPath);
  const marker = Buffer.from('end_header');
  const markerOffset = ply.indexOf(marker);
  if (markerOffset < 0) throw new Error(`Missing PLY header terminator: ${plyPath}`);
  const endOffset = markerOffset + marker.length;
  const dataOffset = endOffset + (ply[endOffset] === 13 ? 2 : 1);
  const header = ply.subarray(0, markerOffset).toString('ascii');
  if (!/^format binary_little_endian 1\.0$/m.test(header)) throw new Error(`Expected binary little endian PLY: ${plyPath}`);
  const vertexCount = Number(header.match(/^element vertex (\d+)$/m)?.[1]);
  const vertexElement = header.match(/^element vertex \d+\s*\n/m);
  const vertexPropertyStart = vertexElement ? vertexElement.index + vertexElement[0].length : -1;
  const nextElement = header.indexOf('element ', vertexPropertyStart);
  const vertexBody = vertexPropertyStart < 0 ? '' : header.slice(vertexPropertyStart, nextElement < 0 ? header.length : nextElement);
  const properties = vertexBody.split(/\r?\n/).map((line) => {
    const scalar = line.match(/^property\s+(\S+)\s+(\S+)$/);
    if (scalar) return { name: scalar[2], type: scalar[1] };
    const list = line.match(/^property\s+list\s+(\S+)\s+(\S+)\s+(\S+)$/);
    if (list) return { name: list[3], list: true, countType: list[1], type: list[2] };
    return null;
  }).filter(Boolean);
  if (!vertexCount || !['x', 'y', 'z', 'red', 'green', 'blue'].every((key) => properties.some((p) => p.name === key))) {
    throw new Error(`PLY lacks required RGB point fields: ${plyPath}`);
  }

  const positions = Buffer.allocUnsafe(vertexCount * 3 * 4);
  const colors = Buffer.allocUnsafe(vertexCount * 3);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const mean = [0, 0, 0];
  const values = {};
  let offset = dataOffset;
  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    for (const property of properties) {
      if (property.list) {
        const count = readScalar(ply, offset, property.countType);
        offset += scalarBytes[property.countType];
        offset += count * scalarBytes[property.type];
        continue;
      }
      const value = readScalar(ply, offset, property.type);
      offset += scalarBytes[property.type];
      if (property.name === 'x' || property.name === 'y' || property.name === 'z' || property.name === 'red' || property.name === 'green' || property.name === 'blue') {
        values[property.name] = value;
      }
    }
    // The Blender Room 626 export uses a different axis conversion from the
    // six OpenMVS GLBs. Keep each dense cloud in its corresponding app model's
    // local coordinate frame so POIs and calibration remain aligned.
    const point = spaceId === 'room-626' ? [values.x, values.z, -values.y] : [values.x, -values.y, values.z];
    const p = vertex * 12;
    for (let axis = 0; axis < 3; axis += 1) {
      positions.writeFloatLE(point[axis], p + axis * 4);
      min[axis] = Math.min(min[axis], point[axis]);
      max[axis] = Math.max(max[axis], point[axis]);
    }
    const rgb = [values.red, values.green, values.blue];
    const c = vertex * 3;
    for (let channel = 0; channel < 3; channel += 1) {
      colors[c + channel] = srgbToLinearByte(rgb[channel]);
      mean[channel] += rgb[channel];
    }
  }
  if (offset !== ply.length) throw new Error(`Point cloud parser ended at ${offset}, expected ${ply.length}: ${plyPath}`);

  const posData = pad4(positions);
  const colorData = pad4(colors);
  const binary = Buffer.concat([posData, colorData]);
  const json = {
    asset: { version: '2.0', generator: 'Hostel Digital Twin RGB point cloud from COLMAP/OpenMVS PLY' },
    extensionsUsed: ['KHR_materials_unlit'],
    extensionsRequired: ['KHR_materials_unlit'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: `${spaceId} source RGB point cloud` }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, material: 0, mode: 0 }] }],
    materials: [{ name: 'Captured COLMAP RGB', extensions: { KHR_materials_unlit: {} }, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 } }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posData.length, target: 34962 },
      { buffer: 0, byteOffset: posData.length, byteLength: colorData.length, target: 34962 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: vertexCount, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5121, count: vertexCount, type: 'VEC3', normalized: true },
    ],
    buffers: [{ byteLength: binary.length }],
  };
  const jsonChunk = pad4(Buffer.from(JSON.stringify(json)), 0x20);
  const binaryChunk = pad4(binary);
  const binHeader = 20 + jsonChunk.length;
  const totalLength = binHeader + 8 + binaryChunk.length;
  const glb = Buffer.allocUnsafe(totalLength);
  glb.writeUInt32LE(0x46546c67, 0);
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(totalLength, 8);
  glb.writeUInt32LE(jsonChunk.length, 12);
  glb.writeUInt32LE(0x4e4f534a, 16);
  jsonChunk.copy(glb, 20);
  glb.writeUInt32LE(binaryChunk.length, binHeader);
  glb.writeUInt32LE(0x004e4942, binHeader + 4);
  binaryChunk.copy(glb, binHeader + 8);
  fs.mkdirSync(testOutputDir, { recursive: true });
  fs.writeFileSync(outputPath, glb, { flag: 'wx' });
  return { spaceId, source: path.relative(projectDir, plyPath), vertices: vertexCount, rgbMean: mean.map((n) => +(n / vertexCount).toFixed(1)), bounds: { min, max }, bytes: glb.length, output: path.relative(viewerDir, outputPath) };
}

for (const [spaceId, folder] of spaces) console.log(JSON.stringify(exportCloud(spaceId, folder)));
