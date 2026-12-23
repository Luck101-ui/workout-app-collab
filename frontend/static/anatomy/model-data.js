import * as THREE from './vendor/build/three.module.js';
import {GLTFLoader} from './vendor/examples/jsm/loaders/GLTFLoader.js';
import {mergeGeometries} from './vendor/examples/jsm/utils/BufferGeometryUtils.js';
import {MeshoptDecoder} from './vendor/meshoptimizer/meshopt_decoder.mjs';
import {downloadModel} from './model-download.js';
const asset=name=>new URL(name,import.meta.url).href;
async function read(name,kind,priority){const r=await fetch(asset(name),{priority});if(!r.ok)throw Error('Anatomy asset unavailable: '+name);return r[kind]();}
function makeGeometry(mesh){
 const original=mesh.geometry,g=new THREE.BufferGeometry();
 for(const field of ['position','normal']){const a=original.getAttribute(field),values=new Float32Array(a.count*3);for(let i=0;i<a.count;i++){values[i*3]=a.getX(i);values[i*3+1]=a.getY(i);values[i*3+2]=a.getZ(i);}g.setAttribute(field,new THREE.BufferAttribute(values,3));}
 const color=original.getAttribute('color');if(color){const values=new Float32Array(color.count*3);for(let i=0;i<color.count;i++){const shade=Math.min(1,Math.max(.28,Math.max(color.getX(i),color.getY(i),color.getZ(i))));values.fill(shade,i*3,i*3+3);}g.setAttribute('color',new THREE.BufferAttribute(values,3));}
 if(original.index)g.setIndex(original.index.clone());g.applyMatrix4(mesh.matrixWorld);return g;
}
export async function prepareModel({background=false,onProgress=()=>{},buffer:preparedBuffer=null}={}){
 const priority=background?'low':'auto';
 const modelBuffer=preparedBuffer||downloadModel({background,onProgress});
 const [mapping,structures,buffer]=await Promise.all([read('mapping.json','json',priority),read('assets/structures.json','json',priority),modelBuffer,MeshoptDecoder.ready]);
 onProgress('Preparing anatomy…');
 const model=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer,asset('assets/'));
 const lookup=new Map();for(const t of mapping.targets)for(const name of t.names){const a=lookup.get(name)||[];a.push(t.entity_id);lookup.set(name,a);}
 const buckets=new Map();model.scene.updateMatrixWorld(true);
 model.scene.traverse(mesh=>{if(!mesh.isMesh)return;const name=mesh.userData.name||mesh.name,targets=lookup.get(name)||[],layer=mesh.userData.layer||'skeleton',key=layer==='skeleton'?layer:name;
  if(!buckets.has(key))buckets.set(key,{name,layer,targets,geometries:[]});buckets.get(key).geometries.push(makeGeometry(mesh));
 });
 const meshes=[];for(const b of buckets.values()){
  const geometry=mergeGeometries(b.geometries);b.geometries.forEach(g=>g.dispose());
  meshes.push({userData:{name:b.name,layer:b.layer,targets:b.targets},attributes:Object.fromEntries(Object.entries(geometry.attributes).map(([key,a])=>[key,{array:a.array,itemSize:a.itemSize,normalized:a.normalized}])),index:geometry.index?.array||null});geometry.dispose();
 }
 model.scene.traverse(m=>{m.geometry?.dispose();if(Array.isArray(m.material))m.material.forEach(x=>x.dispose());else m.material?.dispose();});
 return {mapping,structures,meshes};
}
