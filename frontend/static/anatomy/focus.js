/* Geometry-based Explore framing. Read-only: returns a temporary camera/reveal plan. */
import * as THREE from './vendor/build/three.module.js';
// A small per-mesh triangle tree avoids repeatedly scanning the full anatomy.
function spatialIndex(mesh){
 const g=mesh.geometry,p=g.attributes.position,index=g.index,n=index?index.count:p.count,triangles=[];
 for(let i=0;i<n;i+=3){const vertices=[0,1,2].map(k=>new THREE.Vector3().fromBufferAttribute(p,index?index.getX(i+k):i+k).applyMatrix4(mesh.matrixWorld));const box=new THREE.Box3().setFromPoints(vertices);triangles.push({vertices,box,center:box.getCenter(new THREE.Vector3())});}
 function build(items){const box=new THREE.Box3();for(const t of items)box.union(t.box);if(items.length<=24)return {box,items:items.map(t=>t.vertices)};const size=box.getSize(new THREE.Vector3()),axis=size.x>size.y&&size.x>size.z?'x':size.y>size.z?'y':'z';items.sort((x,y)=>x.center[axis]-y.center[axis]);const mid=items.length>>1;return {box,left:build(items.slice(0,mid)),right:build(items.slice(mid))};}
 const tree=build(triangles),hit=new THREE.Vector3();triangles.length=0;
 function blocked(ray,far,node=tree){if(!ray.intersectsBox(node.box))return false;if(node.items){for(const t of node.items)if(ray.intersectTriangle(...t,false,hit)&&ray.origin.distanceToSquared(hit)<far*far)return true;return false;}return blocked(ray,far,node.left)||blocked(ray,far,node.right);}
 return blocked;
}
export function createExplorerFocus(group){
 const indices=new WeakMap(),bounds=new WeakMap();
 const cache=new WeakMap(),ray=new THREE.Raycaster(),body=new THREE.Box3().setFromObject(group),center=body.getCenter(new THREE.Vector3()),size=body.getSize(new THREE.Vector3());
 function samples(mesh){
  if(cache.has(mesh))return cache.get(mesh);
  const g=mesh.geometry,p=g.attributes.position,index=g.index,n=index?index.count:p.count,triangles=[];let area=0;
  for(let i=0;i<n;i+=3){const points=[0,1,2].map(k=>new THREE.Vector3().fromBufferAttribute(p,index?index.getX(i+k):i+k).applyMatrix4(mesh.matrixWorld)),normal=points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])),weight=normal.length()/2;if(!weight)continue;area+=weight;triangles.push({end:area,point:points[0].add(points[1]).add(points[2]).multiplyScalar(1/3),normal:normal.normalize()});}
  const result=[];let j=0;for(let i=0;i<24&&triangles.length;i++){const at=area*(i+.5)/24;while(triangles[j].end<at)j++;result.push(triangles[j]);}cache.set(mesh,result);return result;
 }
 function plan({camera,orbitTarget,targets,frontBackOnly=false,isVisible=m=>m.visible,isTransparent=m=>m.material.transparent&&m.material.opacity<.2}){
  if(!targets.length)return null;
  group.updateMatrixWorld(true);const points=targets.flatMap(samples),targetSet=new Set(targets),occluders=group.children.filter(m=>!targetSet.has(m)&&isVisible(m)&&!isTransparent(m));
  const probe=camera.clone(),direction=new THREE.Vector3();
  function inspect(position,lookAt,collect=false){
   probe.position.copy(position);probe.lookAt(lookAt);probe.updateMatrixWorld(true);let front=0,visible=0,inFrame=0;const blockers=new Set();
   for(const sample of points){const projected=sample.point.clone().project(probe),framed=Math.abs(projected.x)<.9&&Math.abs(projected.y)<.9&&projected.z>-1&&projected.z<1;if(framed)inFrame++;const facing=Math.max(0,sample.normal.dot(direction.copy(position).sub(sample.point).normalize()));if(facing<.05)continue;front+=facing;if(!framed)continue;
    const distance=position.distanceTo(sample.point);ray.set(position,direction.copy(sample.point).sub(position).normalize());ray.near=0;ray.far=Math.max(0,distance-.001);let blocked=false;for(const mesh of occluders){let box=bounds.get(mesh);if(!box){box=new THREE.Box3().setFromObject(mesh);bounds.set(mesh,box);}if(!ray.ray.intersectsBox(box))continue;let check=indices.get(mesh);if(!check){check=spatialIndex(mesh);indices.set(mesh,check);}if(check(ray.ray,ray.far)){blocked=true;if(collect)blockers.add(mesh);else break;}}if(!blocked)visible+=facing;
   }
   return {position:position.clone(),target:lookAt.clone(),blockers,clear:front?visible/front:0,framed:points.length?inFrame/points.length:0,surfaceScore:visible/Math.max(1,points.length),score:(visible+.35*front)/Math.max(1,points.length)};
  }
  const current=inspect(camera.position,orbitTarget),tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),distance=1.1*Math.max(size.y/(2*tangent),Math.max(size.x,size.z)/(2*tangent*camera.aspect));
  if(frontBackOnly){
   // Canonical candidates make a muscle's side independent of the previous angle.
   // On near ties prefer front, rather than oscillating while stepping the list.
   const front=inspect(center.clone().add(new THREE.Vector3(0,0,distance)),center),back=inspect(center.clone().add(new THREE.Vector3(0,0,-distance)),center),best=back.surfaceScore>front.surfaceScore+.005?back:front;
   const offset=camera.position.clone().sub(orbitTarget),sameSide=offset.z*(best.position.z-center.z)>0,straight=Math.abs(offset.x)<1e-5&&Math.abs(offset.y)<1e-5;
   const keep=straight&&sameSide&&current.framed>=.95,chosen=keep?current:best;
   // Surface browsing orients only: covered portions stay behind opaque anatomy.
   return {...chosen,moved:!keep,targets:targetSet};
  }
  let best=current.framed>=.95?current:null;const azimuth=Math.atan2(camera.position.x-center.x,camera.position.z-center.z);
  // Nearby yaw first: equal candidates preserve the least disruptive view.
  for(const elevation of [0,.3,-.3])for(const offset of [0,Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2,3*Math.PI/4,-3*Math.PI/4,Math.PI]){const angle=azimuth+offset,pos=new THREE.Vector3(Math.sin(angle)*Math.cos(elevation),Math.sin(elevation),Math.cos(angle)*Math.cos(elevation)).multiplyScalar(distance).add(center),candidate=inspect(pos,center);if(candidate.framed>=.95&&(!best||candidate.score>best.score+.005))best=candidate;}
  best??=current;
  const keep=current.framed>=.95&&current.clear>=.75&&current.score>=best.score*.82;
  const chosen=keep?current:best,revealed=inspect(chosen.position,chosen.target,true);return {...revealed,moved:chosen!==current,targets:targetSet};
 }
 return {plan};
}
