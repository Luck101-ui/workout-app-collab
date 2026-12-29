// Both optional Axo packs use the same pinned, same-origin inference runtime.
import { env, pipeline } from '/axo-search/minilm-v1/vendor/transformers.min.js';

env.allowLocalModels = true;
env.allowRemoteModels = false;
env.useBrowserCache = false;
env.localModelPath = new URL('./', import.meta.url).pathname;
env.backends.onnx.wasm.wasmPaths = new URL('/axo-search/minilm-v1/vendor/', import.meta.url).href;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
let recognizer;
self.onmessage = async ({data}) => {
  try {
    if (!recognizer) {
      recognizer = await pipeline('automatic-speech-recognition', 'tiny-en', {
        quantized: true,
        progress_callback: event => {
          if (event.status === 'progress' && event.file.endsWith('.onnx') && event.total > 0) {
            self.postMessage({file:event.file, loaded:event.loaded});
          }
        }
      });
    }
    if (!data.samples) return self.postMessage({ready:true});
    const result = await recognizer(data.samples,{max_new_tokens:128});
    self.postMessage({text:result.text.trim()});
  } catch { self.postMessage({error:true}); }
};
