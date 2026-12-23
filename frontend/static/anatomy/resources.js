/* One preparation per document, shared by background work and demand viewers. */
let cached=null,pending=null;
const abortError=()=>new DOMException('Background preparation cancelled','AbortError');
export function state(){return cached?'ready':pending?'loading':'idle';}
export function prepare({background=false,onProgress=()=>{}}={}){
 if(cached)return Promise.resolve(cached);
 if(pending){if(!background){pending.background=false;pending.onProgress=onProgress;}return pending.promise;}
 let resolve,reject;const task={background,onProgress,worker:null,timer:0,promise:new Promise((yes,no)=>{resolve=yes;reject=no;})};pending=task;
 const finish=(error,data)=>{if(pending!==task)return;clearTimeout(task.timer);task.worker?.terminate();pending=null;if(error)reject(error);else{cached=data;resolve(data);}};
 task.cancel=()=>finish(abortError());
 const fallback=async(error)=>{task.worker?.terminate();task.worker=null;if(task.background)return finish(error);try{const {prepareModel}=await import('./model-data.js');finish(null,await prepareModel({onProgress:task.onProgress}));}catch(e){finish(e);}};
 try{
  if(typeof Worker==='undefined')throw Error('Background preparation is unavailable in this browser');
  task.worker=new Worker(new URL('prepare-worker.js',import.meta.url),{type:'module',name:'Workout anatomy preparation'});
  task.worker.onmessage=e=>{if(pending!==task)return;if(e.data.progress){task.onProgress(e.data.progress);return;}e.data.error?finish(Error(e.data.error)):finish(null,e.data.data);};
  task.worker.onerror=e=>{e.preventDefault();fallback(Error('Model worker unavailable'));};
  task.timer=setTimeout(()=>finish(Error('Model preparation timed out; reopen to retry')),120000);
  task.worker.postMessage({background});
 }catch(error){fallback(error);}
 return task.promise;
}
export function cancelBackground(){if(pending?.background)pending.cancel();}
export function release(){pending?.cancel();cached=null;}
