import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const viewerDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const projectDir = path.resolve(viewerDir, '..');
const outputDir = path.join(viewerDir, 'test-artifacts', 'rgb-mesh-transfer-test');
const sources = {
  'room-626': ['floor_6_room_626', 'room626_virtual_test.ply', 'scene_dense.ply'],
  'corridor-626': ['floor_6_corridor_626', 'batch_virtual_cpu.ply', 'scene_dense.ply'],
  'room-822': ['floor_8_room_822', 'batch_virtual_cpu.ply', 'scene_fixed_dense.ply'],
  'corridor-822': ['floor_8_corridor_822', 'scene_dense_mesh_refined_texture.ply', 'scene_dense.ply'],
  'yoga-hall': ['floor_15_yoga_hall', 'scene_dense_mesh_refined_texture.ply', 'scene_dense.ply'],
  'yoga-corridor': ['floor_15_yoga_hall_corridor', 'scene_dense_mesh_refined_texture.ply', 'scene_dense.ply'],
  lift: ['lift', 'scene_dense_mesh_refined_texture.ply', 'scene_dense.ply'],
};
const types = { int8: 1, uint8: 1, char: 1, uchar: 1, int16: 2, uint16: 2, short: 2, ushort: 2, int32: 4, uint32: 4, float32: 4, float: 4, double: 8, float64: 8 };
function readNumber(buffer, offset, type) {
  switch (type) {
    case 'int8': case 'char': return buffer.readInt8(offset);
    case 'uint8': case 'uchar': return buffer.readUInt8(offset);
    case 'int16': case 'short': return buffer.readInt16LE(offset);
    case 'uint16': case 'ushort': return buffer.readUInt16LE(offset);
    case 'int32': return buffer.readInt32LE(offset);
    case 'uint32': return buffer.readUInt32LE(offset);
    case 'float32': case 'float': return buffer.readFloatLE(offset);
    case 'double': case 'float64': return buffer.readDoubleLE(offset);
    default: throw new Error(`Unsupported PLY type ${type}`);
  }
}
function parseHeader(buffer) {
  const marker = Buffer.from('end_header');
  const markerAt = buffer.indexOf(marker);
  if (markerAt < 0) throw new Error('PLY has no header terminator');
  const end = markerAt + marker.length;
  const header = buffer.subarray(0, markerAt).toString('ascii');
  if (!/^format binary_little_endian 1\.0$/m.test(header)) throw new Error('Expected binary little-endian PLY');
  return { header, offset: end + (buffer[end] === 13 ? 2 : 1) };
}
const sRGBLinear = value => Math.round(255 * (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
function parseDense(plyPath) {
  const buffer = fs.readFileSync(plyPath);
  const { header, offset: dataStart } = parseHeader(buffer);
  const vertexCount = Number(header.match(/^element vertex (\d+)$/m)?.[1]);
  const endVertexProps = header.indexOf('\nelement ', header.indexOf('element vertex '));
  const vertexBlock = header.slice(header.indexOf('element vertex ') + header.slice(header.indexOf('element vertex ')).indexOf('\n') + 1, endVertexProps < 0 ? header.indexOf('end_header') : endVertexProps);
  const properties = vertexBlock.split(/\r?\n/).map(line => {
    const list = line.match(/^property list (\S+) (\S+) (\S+)$/);
    if (list) return { list: true, countType: list[1], type: list[2], name: list[3] };
    const scalar = line.match(/^property (\S+) (\S+)$/);
    return scalar ? { type: scalar[1], name: scalar[2] } : null;
  }).filter(Boolean);
  if (!vertexCount || !['x','y','z','red','green','blue'].every(name => properties.some(p => p.name === name))) throw new Error(`Dense PLY lacks required position/color properties: ${plyPath}`);
  const xyz = new Float32Array(vertexCount * 3);
  const rgb = new Uint8Array(vertexCount * 3);
  const mins = [Infinity, Infinity, Infinity]; const maxs = [-Infinity, -Infinity, -Infinity];
  let offset = dataStart;
  const values = {};
  for (let i = 0; i < vertexCount; i++) {
    for (const property of properties) {
      if (property.list) { const count = readNumber(buffer, offset, property.countType); offset += types[property.countType] + count * types[property.type]; continue; }
      values[property.name] = readNumber(buffer, offset, property.type); offset += types[property.type];
    }
    const p = i * 3;
    xyz[p] = values.x; xyz[p + 1] = values.y; xyz[p + 2] = values.z;
    rgb[p] = values.red; rgb[p + 1] = values.green; rgb[p + 2] = values.blue;
    for (let axis = 0; axis < 3; axis++) { mins[axis] = Math.min(mins[axis], xyz[p + axis]); maxs[axis] = Math.max(maxs[axis], xyz[p + axis]); }
  }
  return { count: vertexCount, xyz, rgb, mins, maxs };
}
function swap(array, a, b) { const t = array[a]; array[a] = array[b]; array[b] = t; }
function buildTree(cloud) {
  const indices = new Uint32Array(cloud.count); for (let i = 0; i < cloud.count; i++) indices[i] = i;
  const left = new Int32Array(cloud.count); const right = new Int32Array(cloud.count); const point = new Uint32Array(cloud.count); left.fill(-1); right.fill(-1);
  const coord = (id, axis) => cloud.xyz[id * 3 + axis]; let next = 0;
  function select(lo, hi, target, axis) {
    while (lo < hi) {
      const pivot = coord(indices[(lo + hi) >>> 1], axis); let i = lo; let j = hi;
      while (i <= j) { while (coord(indices[i], axis) < pivot) i++; while (coord(indices[j], axis) > pivot) j--; if (i <= j) { swap(indices, i, j); i++; j--; } }
      if (target <= j) hi = j; else if (target >= i) lo = i; else return;
    }
  }
  function build(lo, hi, depth) {
    if (lo >= hi) return -1;
    const mid = (lo + hi) >>> 1; const axis = depth % 3; select(lo, hi - 1, mid, axis);
    const node = next++; point[node] = indices[mid];
    left[node] = build(lo, mid, depth + 1); right[node] = build(mid + 1, hi, depth + 1);
    return node;
  }
  return { root: build(0, cloud.count, 0), left, right, point, coord };
}
function nearest(tree, cloud, x, y, z) {
  let best = -1; let bestD2 = Infinity;
  function visit(node, depth) {
    if (node < 0) return;
    const id = tree.point[node]; const p = id * 3;
    const dx = cloud.xyz[p] - x; const dy = cloud.xyz[p + 1] - y; const dz = cloud.xyz[p + 2] - z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bestD2) { bestD2 = d2; best = id; }
    const axis = depth % 3; const delta = (axis === 0 ? x : axis === 1 ? y : z) - tree.coord(id, axis);
    const near = delta < 0 ? tree.left[node] : tree.right[node]; const far = delta < 0 ? tree.right[node] : tree.left[node];
    visit(near, depth + 1); if (delta * delta < bestD2) visit(far, depth + 1);
  }
  visit(tree.root, 0); return { index: best, distance: Math.sqrt(bestD2) };
}
function parseMesh(meshPath, spaceId, cloud, tree) {
  const buffer = fs.readFileSync(meshPath); const { header, offset: dataStart } = parseHeader(buffer);
  const vertexCount = Number(header.match(/^element vertex (\d+)$/m)?.[1]); const faceCount = Number(header.match(/^element face (\d+)$/m)?.[1]);
  const vertexEnd = header.indexOf('\nelement ', header.indexOf('element vertex '));
  const vertexBlock = header.slice(header.indexOf('element vertex ') + header.slice(header.indexOf('element vertex ')).indexOf('\n') + 1, vertexEnd < 0 ? header.indexOf('end_header') : vertexEnd);
  const vertexProps = vertexBlock.split(/\r?\n/).map(line => line.match(/^property (\S+) (\S+)$/)).filter(Boolean);
  if (!vertexCount || !faceCount || vertexProps.length !== 3 || vertexProps.some(p => p[1] !== 'float32' || !['x','y','z'].includes(p[2]))) throw new Error(`Unexpected textured mesh vertex schema: ${meshPath}`);
  const positions = new Float32Array(vertexCount * 3); const colors = new Uint8Array(vertexCount * 3); const sourceColors = new Uint8Array(vertexCount * 3); const vertexDistances = new Float32Array(vertexCount);
  const mins = [Infinity, Infinity, Infinity]; const maxs = [-Infinity, -Infinity, -Infinity];
  const minsRGB = [Infinity,Infinity,Infinity]; const maxsRGB = [-Infinity,-Infinity,-Infinity];
  let sumDistance = 0; let maxDistance = 0; const distances = new Float32Array(vertexCount); const over10cm = {count:0}; const over20cm = {count:0};
  let offset = dataStart;
  for (let i = 0; i < vertexCount; i++) {
    const x = buffer.readFloatLE(offset); const y = buffer.readFloatLE(offset + 4); const z = buffer.readFloatLE(offset + 8); offset += 12;
    const pos = spaceId === 'room-626' ? [x,z,-y] : [x,-y,z];
    const at = i * 3; positions[at] = pos[0]; positions[at + 1] = pos[1]; positions[at + 2] = pos[2];
    for(let a=0;a<3;a++){mins[a]=Math.min(mins[a],pos[a]);maxs[a]=Math.max(maxs[a],pos[a]);}
    const hit = nearest(tree, cloud, x, y, z); const rgbAt = hit.index * 3;
    distances[i] = hit.distance; vertexDistances[i] = hit.distance;
    const source = [cloud.rgb[rgbAt],cloud.rgb[rgbAt+1],cloud.rgb[rgbAt+2]];
    for(let c=0;c<3;c++){const linear=sRGBLinear(source[c]);colors[at+c]=linear;sourceColors[at+c]=source[c];minsRGB[c]=Math.min(minsRGB[c],source[c]);maxsRGB[c]=Math.max(maxsRGB[c],source[c]);}
    sumDistance += hit.distance; maxDistance = Math.max(maxDistance, hit.distance); if(hit.distance > .1) over10cm.count++; if(hit.distance > .2) over20cm.count++;
  }
  const indexOffset = Buffer.alloc(faceCount * 12); let indicesBytes = indexOffset; let validFaces = 0;
  for(let face=0;face<faceCount;face++){
    const indexCount=buffer.readUInt8(offset++); if(indexCount!==3)throw new Error(`Non-triangle face in ${meshPath}`);
    const a=buffer.readUInt32LE(offset);const b=buffer.readUInt32LE(offset+4);const c=buffer.readUInt32LE(offset+8);offset+=12;
    const uvCount=buffer.readUInt8(offset++);offset+=uvCount*4;
    const textureNumber=header.match(/^property int32 texnumber$/m); if(textureNumber)offset+=4;
    indexOffset.writeUInt32LE(a,validFaces*12);indexOffset.writeUInt32LE(b,validFaces*12+4);indexOffset.writeUInt32LE(c,validFaces*12+8);validFaces++;
  }
  indicesBytes=indexOffset.subarray(0,validFaces*12);
  if (validFaces !== faceCount || offset !== buffer.length) throw new Error(`PLY read mismatch for ${meshPath}: ${validFaces}/${faceCount}, offset ${offset}/${buffer.length}`);
  distances.sort();
  const percentile = q => distances[Math.min(vertexCount-1,Math.floor(q*(vertexCount-1)))];
  return { vertexCount,faceCount,positions,colors,sourceColors,vertexDistances,indicesBytes,mins,maxs,rgbRange:[minsRGB,maxsRGB],nearestMean:sumDistance/vertexCount,nearestMax:maxDistance,nearestOver10cm:over10cm.count/vertexCount,nearestOver20cm:over20cm.count/vertexCount,nearestP50:percentile(.5),nearestP90:percentile(.9),nearestP95:percentile(.95),nearestP99:percentile(.99) };
}
function pad4(buffer, fill = 0) { const padding = (4 - buffer.length % 4) % 4; return padding ? Buffer.concat([buffer, Buffer.alloc(padding, fill)]) : buffer; }
function writeGLB(outputPath, model) {
  const positions=Buffer.from(model.positions.buffer,model.positions.byteOffset,model.positions.byteLength); const colors=Buffer.from(model.colors.buffer,model.colors.byteOffset,model.colors.byteLength);
  const posPad=pad4(positions);const colorPad=pad4(colors);const indexPad=pad4(model.indicesBytes);const binary=Buffer.concat([posPad,colorPad,indexPad]);
  const json={asset:{version:'2.0',generator:'Hostel Twin nearest original COLMAP RGB transfer test'},extensionsUsed:['KHR_materials_unlit'],extensionsRequired:['KHR_materials_unlit'],scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:`${model.spaceId} RGB transferred source mesh`}],meshes:[{primitives:[{attributes:{POSITION:0,COLOR_0:1},indices:2,material:0,mode:4}]}],materials:[{name:'Original COLMAP vertex RGB',extensions:{KHR_materials_unlit:{}},pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:1}}],bufferViews:[{buffer:0,byteOffset:0,byteLength:positions.length,target:34962},{buffer:0,byteOffset:posPad.length,byteLength:colors.length,target:34962},{buffer:0,byteOffset:posPad.length+colorPad.length,byteLength:model.indicesBytes.length,target:34963}],accessors:[{bufferView:0,componentType:5126,count:model.vertexCount,type:'VEC3',min:model.mins,max:model.maxs},{bufferView:1,componentType:5121,count:model.vertexCount,type:'VEC3',normalized:true},{bufferView:2,componentType:5125,count:model.faceCount*3,type:'SCALAR',min:[0],max:[model.vertexCount-1]}],buffers:[{byteLength:binary.length}]};
  const jp=pad4(Buffer.from(JSON.stringify(json)),0x20);const bp=pad4(binary);const total=20+jp.length+8+bp.length;const glb=Buffer.allocUnsafe(total);glb.writeUInt32LE(0x46546c67,0);glb.writeUInt32LE(2,4);glb.writeUInt32LE(total,8);glb.writeUInt32LE(jp.length,12);glb.writeUInt32LE(0x4e4f534a,16);jp.copy(glb,20);glb.writeUInt32LE(bp.length,20+jp.length);glb.writeUInt32LE(0x004e4942,24+jp.length);bp.copy(glb,28+jp.length);fs.writeFileSync(outputPath,glb,{flag:'wx'});
}
const spaceId=process.argv[2]||'room-822';const reportOnly=process.argv.includes('--report-only');const source=sources[spaceId];if(!source)throw new Error(`Unknown space ${spaceId}`);
const [folder,meshName,denseName]=source;const sourceDir=path.join(projectDir,'reconstruction_batch_clean',folder);const dense=parseDense(path.join(sourceDir,denseName));console.log(`Parsed ${dense.count.toLocaleString()} original RGB points for ${spaceId}`);const tree=buildTree(dense);console.log(`Built nearest-color index for ${spaceId}`);const mesh=parseMesh(path.join(sourceDir,meshName),spaceId,dense,tree);console.log(JSON.stringify({spaceId,vertices:mesh.vertexCount,triangles:mesh.faceCount,nearestMean:mesh.nearestMean,nearestMax:mesh.nearestMax,nearestOver10cm:mesh.nearestOver10cm,nearestOver20cm:mesh.nearestOver20cm,nearestP50:mesh.nearestP50,nearestP90:mesh.nearestP90,nearestP95:mesh.nearestP95,nearestP99:mesh.nearestP99,rgbRange:mesh.rgbRange,bounds:{min:mesh.mins,max:mesh.maxs}}));
if(process.argv.includes('--completion-data')){const completionDir=path.join(viewerDir,'test-artifacts','color-completion');fs.mkdirSync(completionDir,{recursive:true});const header=Buffer.alloc(4);header.writeUInt32LE(mesh.vertexCount);const data=Buffer.allocUnsafe(mesh.vertexCount*7);const sourceColorBuffer=Buffer.from(mesh.sourceColors.buffer,mesh.sourceColors.byteOffset,mesh.sourceColors.byteLength);for(let i=0;i<mesh.vertexCount;i++){const at=i*3,offset=i*7;sourceColorBuffer.copy(data,offset,at,at+3);data.writeFloatLE(mesh.vertexDistances[i],offset+3);}const output=path.join(completionDir,`${spaceId}-source-rgb-distance.bin`);fs.writeFileSync(output,Buffer.concat([header,data]),{flag:'wx'});console.log(`Source RGB and nearest distances written: ${path.relative(viewerDir,output)}`);}
if(!reportOnly){fs.mkdirSync(outputDir,{recursive:true});const outputPath=path.join(outputDir,`${spaceId}.glb`);writeGLB(outputPath,{...mesh,spaceId});console.log(`Test-only mesh written: ${path.relative(viewerDir,outputPath)}`);}
