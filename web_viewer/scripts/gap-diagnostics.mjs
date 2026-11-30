import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '../..');
const outputRoot = path.join(root, 'derived', 'repaired');
const topology = JSON.parse(await readFile(path.join(root, 'web_viewer/test-artifacts/interior-topology-report.json'), 'utf8'));
const spaces = [
  ['room-626','Floor 6 Room 626','floor_6_room_626','room626_virtual_test.ply'],
  ['corridor-626','Floor 6 Corridor 626','floor_6_corridor_626','batch_virtual_cpu.ply'],
  ['room-822','Floor 8 Room 822','floor_8_room_822','batch_virtual_cpu.ply'],
  ['corridor-822','Floor 8 Corridor 822','floor_8_corridor_822','scene_dense_mesh_refined_texture.ply'],
  ['yoga-hall','Floor 15 Yoga Hall','floor_15_yoga_hall','scene_dense_mesh_refined_texture.ply'],
  ['yoga-corridor','Floor 15 Yoga Hall Corridor','floor_15_yoga_hall_corridor','scene_dense_mesh_refined_texture.ply'],
  ['lift','Common Lift','lift','scene_dense_mesh_refined_texture.ply'],
];
const meshName = Object.fromEntries(spaces.map(([id,,,mesh]) => [id,mesh]));
const cloudPath = space => path.join(root,'reconstruction_batch_clean',space,space==='floor_8_room_822'?'scene_fixed_dense.ply':'scene_dense.ply');
const u8 = new DataView(new ArrayBuffer(4));
const types = {
  char:[1,(b,o)=>b.readInt8(o)], int8:[1,(b,o)=>b.readInt8(o)], uchar:[1,(b,o)=>b.readUInt8(o)], uint8:[1,(b,o)=>b.readUInt8(o)],
  short:[2,(b,o)=>b.readInt16LE(o)], int16:[2,(b,o)=>b.readInt16LE(o)], ushort:[2,(b,o)=>b.readUInt16LE(o)], uint16:[2,(b,o)=>b.readUInt16LE(o)],
  int:[4,(b,o)=>b.readInt32LE(o)], int32:[4,(b,o)=>b.readInt32LE(o)], uint:[4,(b,o)=>b.readUInt32LE(o)], uint32:[4,(b,o)=>b.readUInt32LE(o)],
  float:[4,(b,o)=>b.readFloatLE(o)], float32:[4,(b,o)=>b.readFloatLE(o)], double:[8,(b,o)=>b.readDoubleLE(o)], float64:[8,(b,o)=>b.readDoubleLE(o)],
};

function parseHeader(buffer) {
  const end = buffer.indexOf(Buffer.from('end_header'));
  if (end < 0) throw new Error('PLY header has no end_header');
  const header = buffer.toString('ascii',0,end).split(/\r?\n/);
  let offset=end+'end_header'.length;
  if (buffer[offset]===13) offset++;
  if (buffer[offset]===10) offset++;
  let current=null;
  const elements=[];
  for(const line of header){
    const p=line.trim().split(/\s+/);
    if(p[0]==='format'&&p[1]!=='binary_little_endian')throw new Error(`Unsupported PLY format ${p[1]}`);
    if(p[0]==='element'){current={name:p[1],count:Number(p[2]),properties:[]};elements.push(current);}
    else if(p[0]==='property'&&current){
      if(p[1]==='list')current.properties.push({list:true,countType:p[2],type:p[3],name:p[4]});
      else current.properties.push({list:false,type:p[1],name:p[2]});
    }
  }
  return {header,offset,elements};
}

function parseCloud(buffer){
  const parsed=parseHeader(buffer);
  const vertex=parsed.elements.find(e=>e.name==='vertex');
  if(!vertex)throw new Error('No vertex element');
  const n=vertex.count;
  const xyz=new Float32Array(n*3);
  const rgb={red:[Infinity,-Infinity,0],green:[Infinity,-Infinity,0],blue:[Infinity,-Infinity,0]};
  let offset=parsed.offset;
  for(let i=0;i<n;i++){
    let x,y,z;
    for(const p of vertex.properties){
      const [size,read]=types[p.type];
      if(p.list){const count=buffer.readUInt8(offset);offset+=1;offset+=types[p.type][0]*count;continue;}
      const v=read(buffer,offset);offset+=size;
      if(p.name==='x')x=v;else if(p.name==='y')y=v;else if(p.name==='z')z=v;
      else if(p.name==='red'||p.name==='green'||p.name==='blue'){const s=rgb[p.name];s[0]=Math.min(s[0],v);s[1]=Math.max(s[1],v);s[2]+=v;}
    }
    xyz[i*3]=x;xyz[i*3+1]=y;xyz[i*3+2]=z;
  }
  return {xyz,n,offset,header:parsed.header,rgb:Object.fromEntries(Object.entries(rgb).map(([k,[min,max,sum]])=>[k,{min,max,mean:sum/n}]))};
}

function comparePoint(xyz,a,b,axis){const d=xyz[a*3+axis]-xyz[b*3+axis];return d||a-b;}
function selectMedian(ids,lo,hi,k,xyz,axis){
  while(lo<hi){
    const pivot=ids[(lo+hi)>>1];let i=lo,j=hi;
    while(i<=j){while(comparePoint(xyz,ids[i],pivot,axis)<0)i++;while(comparePoint(xyz,ids[j],pivot,axis)>0)j--;if(i<=j){const t=ids[i];ids[i]=ids[j];ids[j]=t;i++;j--;}}
    if(k<=j)hi=j;else if(k>=i)lo=i;else return;
  }
}
function buildTree(xyz,n){
  const ids=new Int32Array(n),left=new Int32Array(n),right=new Int32Array(n),axisAt=new Uint8Array(n);left.fill(-1);right.fill(-1);
  for(let i=0;i<n;i++)ids[i]=i;
  function build(lo,hi,depth){if(lo>hi)return -1;const axis=depth%3,mid=(lo+hi)>>1;selectMedian(ids,lo,hi,mid,xyz,axis);const node=ids[mid];axisAt[node]=axis;left[node]=build(lo,mid-1,depth+1);right[node]=build(mid+1,hi,depth+1);return node;}
  return {root:build(0,n-1,0),left,right,axisAt};
}
function nearestDistance(index,xyz,tree){
  const q=index*3;let best=Infinity;
  function visit(node){if(node<0)return;const p=node*3,dx=xyz[p]-xyz[q],dy=xyz[p+1]-xyz[q+1],dz=xyz[p+2]-xyz[q+2],d=dx*dx+dy*dy+dz*dz;if(node!==index&&d<best)best=d;const axis=tree.axisAt[node],delta=xyz[q+axis]-xyz[p+axis],near=delta<0?tree.left[node]:tree.right[node],far=delta<0?tree.right[node]:tree.left[node];visit(near);if(delta*delta<best)visit(far);}
  visit(tree.root);return Math.sqrt(best);
}
function median(values){values.sort((a,b)=>a-b);const m=values.length>>1;return values.length%2?values[m]:(values[m-1]+values[m])/2;}
function sampleSpacing(cloud){
  const {xyz,n}=cloud;const tree=buildTree(xyz,n);let seed=0x6d2b79f5;const chosen=new Set();const count=Math.min(5000,n);
  while(chosen.size<count){seed=(Math.imul(seed,1664525)+1013904223)>>>0;chosen.add(Math.floor((seed/4294967296)*n));}
  const distances=[];for(const i of chosen)distances.push(nearestDistance(i,xyz,tree));
  const s=median(distances);return {s,sampleCount:distances.length,p5:quantile(distances,.05),p50:s,p95:quantile(distances,.95),over3s:distances.filter(d=>d>3*s).length,over5s:distances.filter(d=>d>5*s).length};
}
function quantile(sortedLike,q){const a=[...sortedLike].sort((x,y)=>x-y);return a[Math.min(a.length-1,Math.floor(q*(a.length-1)))];}

function heatmapSvg(xyz,n,bounds,title){
  const w=384,h=320,pad=24,innerW=w-pad*2,innerH=h-pad*2,cols=128,rows=96,counts=new Uint32Array(cols*rows);
  const axes=title==='XZ'?[0,2]:title==='XY'?[0,1]:[2,1],a=axes[0],b=axes[1],amin=bounds.min[a],amax=bounds.max[a],bmin=bounds.min[b],bmax=bounds.max[b];let max=0;
  for(let i=0;i<n;i++){const x=Math.min(cols-1,Math.max(0,Math.floor((xyz[i*3+a]-amin)/Math.max(amax-amin,1e-9)*cols)));const y=Math.min(rows-1,Math.max(0,Math.floor((xyz[i*3+b]-bmin)/Math.max(bmax-bmin,1e-9)*rows)));const k=(rows-1-y)*cols+x;max=Math.max(max,++counts[k]);}
  const rects=[];for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const c=counts[y*cols+x];if(!c)continue;const v=Math.round(255*Math.log1p(c)/Math.log1p(max||1));rects.push(`<rect x="${pad+x*innerW/cols}" y="${pad+y*innerH/rows}" width="${Math.ceil(innerW/cols)}" height="${Math.ceil(innerH/rows)}" fill="rgb(${Math.min(255,40+v)},${Math.min(255,80+v/2)},${Math.max(0,170-v/2)})"/>`);}
  const empty=(counts.length-counts.filter(Boolean).length)/counts.length;
  return {svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#171a19"/><text x="${pad}" y="17" fill="#f3efe3" font-family="Arial" font-size="13">${title} density · log count · empty bins ${ (empty*100).toFixed(1)}%</text>${rects.join('')}</svg>`,emptyBinFraction:empty,maxBinCount:max};
}

function photoCount(space){
  const dir=path.join(root,'reconstruction_batch_clean',space),lines=requireText;
  return readFile(path.join(dir,'sparse_text/images.txt'),'utf8').then(async text=>{const names=text.split(/\r?\n/).filter(line=>/^\d+\s/.test(line)).map(line=>line.trim().split(/\s+/).at(-1));let found=0;for(const name of names)if(await fileExists(path.join(dir,'images',name)))found++;return {registered:names.length,sourceImagesFound:found,examples:names.slice(0,3)};});
}
const requireText=readFile;async function fileExists(p){try{await readFile(p,{flag:'r'});return true;}catch{return false;}}

if(process.argv[2]==='--pilot-cloud'){
  const pilotPath=path.resolve(process.argv[3]);
  const cloud=parseCloud(await readFile(pilotPath));
  const spacing=sampleSpacing(cloud);
  const original=JSON.parse(await readFile(path.join(outputRoot,'room-626','diagnostic-data.json'),'utf8'));
  const report={space:'room-626',original:{path:original.pointCloudSource,points:original.sourcePointCount,spacing:original.nearestNeighbourSpacing.s,rgb:original.rgbStats},pilot:{path:path.relative(root,pilotPath),points:cloud.n,spacing:spacing.s,spacingPercentiles:spacing,rgb:cloud.rgb},pointCountRatio:cloud.n/original.sourcePointCount,spacingRatio:spacing.s/original.nearestNeighbourSpacing.s};
  const out=path.join(outputRoot,'room-626','pilot','densify-comparison.json');
  await writeFile(out,JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
}else for(const [id,label,space,mesh] of spaces){
  console.log(`${id}: parsing dense cloud`);
  const dir=path.join(outputRoot,id);await mkdir(path.join(dir,'screenshots'),{recursive:true});
  const cloud=parseCloud(await readFile(cloudPath(space)));
  console.log(`${id}: ${cloud.n.toLocaleString()} points, building sampled exact k-d tree`);
  const spacing=sampleSpacing(cloud);
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<cloud.n;i++)for(let a=0;a<3;a++){const v=cloud.xyz[i*3+a];min[a]=Math.min(min[a],v);max[a]=Math.max(max[a],v);}
  const bounds={min,max};
  const meshPath=path.join(root,'reconstruction_batch_clean',space,mesh),meshBuffer=await readFile(meshPath),mh=parseHeader(meshBuffer),atlasNames=mh.header.filter(line=>/^comment TextureFile\s/.test(line)).map(line=>line.replace(/^comment TextureFile\s+/,'').trim());
  const atlases=[];
  for(const filename of atlasNames){const full=path.join(root,'reconstruction_batch_clean',space,filename);const meta=await sharp(full).metadata();const raw=await sharp(full).resize(1024,1024,{fit:'fill'}).removeAlpha().raw().toBuffer();let black=0,orange=0;for(let i=0;i<raw.length;i+=3){if(raw[i]<3&&raw[i+1]<3&&raw[i+2]<3)black++;if(raw[i]>252&&raw[i+1]>=124&&raw[i+1]<=131&&raw[i+2]>=34&&raw[i+2]<=44)orange++;}atlases.push({file:path.relative(root,full),width:meta.width,height:meta.height,bytes:(await readFile(full)).length,sampledBlackFraction:black/(raw.length/3),sampledOrangeSentinelFraction:orange/(raw.length/3)});}
  const photos=await photoCount(space);
  const topo=topology.find(x=>x.space===id);
  const density={};for(const proj of ['XZ','XY','ZY']){const heat=heatmapSvg(cloud.xyz,cloud.n,bounds,proj);density[proj]={emptyBinFraction:heat.emptyBinFraction,maxBinCount:heat.maxBinCount};await sharp(Buffer.from(heat.svg)).png().toFile(path.join(dir,`density-${proj.toLowerCase()}.png`));}
  const originalScreenshot=path.join(root,'web_viewer/test-artifacts/exploration-acceptance',`walk-${id}.png`);
  const shot=await readFile(originalScreenshot),meta=await sharp(shot).metadata();
  const overlay=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${meta.width}" height="62"><rect width="100%" height="100%" fill="#151a18" fill-opacity=".94"/><text x="22" y="26" fill="#f5f0e3" font-family="Arial" font-size="16" font-weight="bold">${label.toUpperCase()} · ORIGINAL BROWSER VIEW</text><text x="22" y="48" fill="#e5bd73" font-family="Arial" font-size="12">DIAGNOSTIC ONLY · NO REPAIR APPLIED · s = ${spacing.s.toPrecision(4)} reconstruction units</text></svg>`);
  await sharp(shot).composite([{input:overlay,left:0,top:0}]).png().toFile(path.join(dir,'screenshots','original-walk-diagnostic.png'));
  const report={id,label,spaceFolder:space,pointCloudSource:path.relative(root,cloudPath(space)),sourcePointCount:cloud.n,rgbStats:cloud.rgb,nearestNeighbourSpacing:spacing,bounds,density,photoRegistration:photos,meshSource:path.relative(root,meshPath),meshVertices:topo?.vertices,meshTriangles:topo?.triangles,meshConnectedComponents:topo?.connectedComponentsBySharedVertices,boundaryEdges:topo?.boundaryEdges,boundaryEdgePercentage:topo?.boundaryEdgePercent,nonManifoldEdges:topo?.nonManifoldEdges,watertight:topo?.watertightByEdgeIncidence,textureAtlases:atlases};
  await writeFile(path.join(dir,'diagnostic-data.json'),JSON.stringify(report,null,2));
  const md=`# Diagnostic — ${label}\n\n## Inputs\n\n- RGB point cloud: \`${report.pointCloudSource}\` (${cloud.n.toLocaleString()} points). Original retained unchanged.\n- COLMAP text sparse model: \`reconstruction_batch_clean/${space}/sparse_text/{cameras.txt,images.txt,points3D.txt}\`.\n- Registered images: ${photos.registered}; matching read-only source images found: ${photos.sourceImagesFound}.\n- Textured mesh: \`${report.meshSource}\` (${topo?.vertices.toLocaleString()} vertices, ${topo?.triangles.toLocaleString()} triangles).\n- Texture atlases: ${atlases.map(x=>`\`${x.file}\` (${x.width}×${x.height})`).join(', ')||'none referenced in PLY header'}. Sampled atlas black/sentinel fractions are diagnostic only and do not decide whether a physical surface exists.\n\n## Scale and point density\n\nSampled exact nearest-neighbour spacing: **s = ${spacing.s.toPrecision(5)} reconstruction units** from ${spacing.sampleCount.toLocaleString()} deterministic queries against the full cloud using a k-d tree. P5 ${spacing.p5.toPrecision(4)}, median ${spacing.p50.toPrecision(4)}, P95 ${spacing.p95.toPrecision(4)}. The sampled fraction whose nearest point is >3s is ${(100*spacing.over3s/spacing.sampleCount).toFixed(2)}%; >5s is ${(100*spacing.over5s/spacing.sampleCount).toFixed(2)}%. These are isolated-point indicators, not automatic deletion decisions.\n\nDensity maps use log-count orthographic bins. Empty-bin percentages cover the entire bounding rectangle and include background and unobserved planes, so they are **not hole percentages**.\n\n![XZ density](density-xz.png)\n\n![XY density](density-xy.png)\n\n![ZY density](density-zy.png)\n\n## Mesh topology and colour\n\n- Shared-index components: ${topo?.connectedComponentsBySharedVertices}; boundary edges: ${topo?.boundaryEdges} (${topo?.boundaryEdgePercent.toFixed(3)}%); non-manifold edges: ${topo?.nonManifoldEdges}; watertight by edge incidence: ${topo?.watertightByEdgeIncidence}.\n- The mesh source PLY has no stored vertex normals; its face orientation is not globally changed. Boundary-loop sizing, duplicate-position audit and per-face winding consistency were not computed by the current topology pass.\n- Dense point RGB range: R ${cloud.rgb.red.min}–${cloud.rgb.red.max}, G ${cloud.rgb.green.min}–${cloud.rgb.green.max}, B ${cloud.rgb.blue.min}–${cloud.rgb.blue.max}.\n\n## Gap classification and action\n\n- **A — small, same-surface fillable:** none certified. No gap has passed plane-boundary segmentation plus camera-ray visibility checks.\n- **B — ambiguous/sparse:** the low-density regions in the heatmaps remain class B. The heatmaps are not plane-aware, and no fill is permitted from these views alone.\n- **C — genuine opening/object clearance:** existing doors, windows, corridor entries, lift opening and furniture clearances are protected; this diagnostic did not label their per-pixel extents. Brightness is not used to classify geometry.\n- No points or mesh faces were added, removed, moved or recoloured. No atlas was edited. No region is claimed repaired.\n\n![Original browser view](screenshots/original-walk-diagnostic.png)\n\nThis space remains eligible for a pilot only after a small class-A region is supported by surface segmentation and camera visibility evidence. Original and RGB point-cloud representations remain switchable in the viewer.\n`;
  await writeFile(path.join(dir,'DIAGNOSTIC.md'),md,'utf8');
  const log=`# Repair log — ${label}\n\nStatus: **NO REPAIR APPLIED**. Original point cloud and textured mesh retained unchanged.\n\n- Regions repaired: none.\n- Photographic fills: 0 points.\n- Interpolated fills: 0 points; no approximations were introduced.\n- Added point count / percentage: 0 / 0%.\n- Class B: all density-only candidate regions; plane membership and camera visibility were not established.\n- Class C: physical openings and object clearances are protected; no hole was filled.\n- Pilot result: no class-A pilot region could be selected without guessing from an unsegmented density map. Filling by threshold would violate the camera-visibility and geometry-only rules.\n- Mesh work: none; the source mesh has ${topo?.boundaryEdgePercent.toFixed(3)}% boundary edges and ${topo?.connectedComponentsBySharedVertices} components. Opening/door identity has not been inferred from boundary loops.\n- Textures: none modified.\n\nSee [DIAGNOSTIC.md](DIAGNOSTIC.md), density maps and the annotated original browser view.\n`;
  await writeFile(path.join(dir,'REPAIR_LOG.md'),log,'utf8');
  console.log(`${id}: s=${spacing.s.toPrecision(4)}, points=${cloud.n}, photos=${photos.sourceImagesFound}/${photos.registered}, atlases=${atlases.length}`);
  cloud.xyz=null;
  if(global.gc)global.gc();
}
