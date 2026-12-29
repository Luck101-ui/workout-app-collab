import { encode } from './encoder.js';

let index;
async function loadIndex() {
  const responses = await Promise.all(['topics.json', 'vectors.bin'].map(path => fetch(new URL(path, import.meta.url))));
  if (responses.some(response => !response.ok)) throw Error('Guide index unavailable');
  const ids = await responses[0].json();
  const vectors = new Int8Array(await responses[1].arrayBuffer());
  if (vectors.length !== ids.length * 384) throw Error('Invalid guide index');
  return { ids, vectors };
}

self.onmessage = async ({ data: { request, question } }) => {
  try {
    index ||= loadIndex();
    const [{ ids, vectors }, embedding] = await Promise.all([index, encode(question)]);
    const scores = new Map();
    ids.forEach((id, row) => {
      let score = 0;
      for (let i = 0; i < 384; i++) score += embedding.data[i] * vectors[row * 384 + i] / 127;
      scores.set(id, Math.max(scores.get(id) ?? -1, score));
    });
    self.postMessage({ request, matches: [...scores].sort((a, b) => b[1] - a[1]).slice(0, 3) });
  } catch {
    self.postMessage({ request, error: true });
  }
};
