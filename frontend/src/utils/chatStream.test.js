import { readChatStream } from './chatStream';
import { ollamaChunks, toNdjson, streamResponse } from '../test/ollamaStream';

const collect = async (response) => {
  const parts = [];
  await readChatStream(response, (c) => parts.push(c));
  return parts;
};

describe('readChatStream', () => {
  it('emits each non-empty content chunk in order', async () => {
    const parts = await collect(streamResponse([toNdjson(ollamaChunks)]));
    expect(parts).toEqual(['<think>simple', '</think>Hello', ' there!']);
  });

  it('reassembles JSON lines split across network chunks', async () => {
    const text = toNdjson(ollamaChunks);
    const pieces = [text.slice(0, 17), text.slice(17, 90), text.slice(90)];
    expect(await collect(streamResponse(pieces))).toEqual(['<think>simple', '</think>Hello', ' there!']);
  });

  it('handles a final line without a trailing newline', async () => {
    const last = JSON.stringify({ message: { content: 'tail' } });
    expect(await collect(streamResponse([last]))).toEqual(['tail']);
  });

  it('skips blank lines and chunks without message content', async () => {
    const text = '\n' + JSON.stringify({ done: true }) + '\n\n' + JSON.stringify({ message: {} }) + '\n';
    expect(await collect(streamResponse([text]))).toEqual([]);
  });

  it('rejects when the server responds with an error status', async () => {
    const response = new Response('boom', { status: 502 });
    await expect(readChatStream(response, () => {})).rejects.toThrow('status 502');
  });
});
