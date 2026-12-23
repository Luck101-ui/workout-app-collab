import modelAsset from './model-asset.js';
export async function downloadModel({background=false,onProgress=()=>{}}={}){
 onProgress('Downloading anatomy…');
 const response=await fetch(modelAsset.url,{priority:background?'low':'auto'});
 if(!response.ok)throw Error('Anatomy model unavailable');
 return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
