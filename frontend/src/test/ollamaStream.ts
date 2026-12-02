// Recorded shape of Ollama /api/chat streaming output, as relayed by the backend.
export const ollamaChunks = [
  { model: 'deepseek-r1:1.5b', message: { role: 'assistant', content: '<think>simple' }, done: false },
  { model: 'deepseek-r1:1.5b', message: { role: 'assistant', content: '</think>Hello' }, done: false },
  { model: 'deepseek-r1:1.5b', message: { role: 'assistant', content: ' there!' }, done: false },
  { model: 'deepseek-r1:1.5b', message: { role: 'assistant', content: '' }, done: true },
];

export const toNdjson = (chunks: object[]) => chunks.map((c) => JSON.stringify(c)).join('\n') + '\n';

// Builds a fetch Response whose body streams the given pieces (strings or raw bytes) in order.
export function streamResponse(pieces: (string | Uint8Array)[], init: ResponseInit = {}) {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      pieces.forEach((p) => controller.enqueue(typeof p === 'string' ? encoder.encode(p) : p));
      controller.close();
    },
  });
  return new Response(body, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' }, ...init });
}
