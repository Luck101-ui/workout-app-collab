/* Download, decode and group geometry without a canvas or WebGL context. */
import {downloadModel} from './model-download.js';
self.onmessage=async event=>{
 try{
  const options={...event.data,onProgress:progress=>self.postMessage({progress})};
  // Start the largest transfer while Three.js and the decoder load.
  const [buffer,{prepareModel}]=await Promise.all([downloadModel(options),import('./model-data.js')]);
  const data=await prepareModel({...options,buffer}),buffers=[];
  for(const mesh of data.meshes){for(const a of Object.values(mesh.attributes))buffers.push(a.array.buffer);if(mesh.index)buffers.push(mesh.index.buffer);}
  self.postMessage({data},[...new Set(buffers)]);
 }catch(error){self.postMessage({error:error.message||'Model preparation failed'});}
};
