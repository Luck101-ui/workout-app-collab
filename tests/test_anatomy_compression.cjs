const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib'),{createHash}=require('node:crypto');
function glb(buffer){const n=buffer.readUInt32LE(12);return {json:JSON.parse(buffer.subarray(20,20+n)),bin:buffer.subarray(28+n)};}
test('compressed model preserves every attribute byte and oriented source triangle',async()=>{
 const {default:asset}=await import('../static/anatomy/model-asset.js'),{MeshoptDecoder:D}=await import('../static/anatomy/vendor/meshoptimizer/meshopt_decoder.mjs');await D.ready;
 const packed=fs.readFileSync('./static'+asset.url);assert.equal(createHash('sha256').update(packed).digest('hex'),asset.sha256);assert(packed.length<4.5e6,'model transfer budget');
 const original=glb(fs.readFileSync('./static/anatomy/assets/ecorche.glb')),optimized=glb(zlib.gunzipSync(packed));
 for(const field of ['nodes','meshes','accessors','scenes','materials'])assert.deepEqual(optimized.json[field],original.json[field],field);
 assert.equal(optimized.json.bufferViews.length,original.json.bufferViews.length);let triangles=0;
 for(const [i,view] of optimized.json.bufferViews.entries()){
  const ext=view.extensions.EXT_meshopt_compression,decoded=new Uint8Array(ext.count*ext.byteStride);D.decodeGltfBuffer(decoded,ext.count,ext.byteStride,optimized.bin.subarray(ext.byteOffset,ext.byteOffset+ext.byteLength),ext.mode);
  const source=original.json.bufferViews[i],raw=original.bin.subarray(source.byteOffset,source.byteOffset+source.byteLength);
  if(ext.mode==='ATTRIBUTES')assert.deepEqual(Buffer.from(decoded),raw,'attribute '+i);
  else{const actual=new Uint16Array(decoded.buffer),expected=new Uint16Array(raw.buffer,raw.byteOffset,raw.length/2);for(let n=0;n<actual.length;n+=3){assert([0,1,2].some(k=>[0,1,2].every(j=>actual[n+j]===expected[n+(j+k)%3])),'oriented triangle '+i+':'+n);triangles++;}}
 }
 console.log('Preserved',original.json.meshes.length,'source meshes and',triangles,'triangles; transfer',packed.length,'bytes.');
});
