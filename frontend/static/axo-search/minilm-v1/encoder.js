import { env, pipeline } from './vendor/transformers.min.js';

env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = new URL('./', import.meta.url).pathname;
env.useBrowserCache = false; // The service worker owns the versioned optional pack.
env.backends.onnx.wasm.wasmPaths = new URL('./vendor/', import.meta.url).href;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;

let encoder;
export async function encode(sentences) {
  encoder ||= pipeline('feature-extraction', 'minilm', { quantized: true });
  const model = await encoder;
  return model(sentences, { pooling: 'mean', normalize: true });
}
