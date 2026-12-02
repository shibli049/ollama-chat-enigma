import { readChatStream } from './chatStream';
import { ollamaChunks, toNdjson, streamResponse } from '../test/ollamaStream';

const collect = async (response: Response) => {
  const parts: string[] = [];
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

  it('decodes a multi-byte character split across network chunks', async () => {
    const bytes = new TextEncoder().encode(JSON.stringify({ message: { content: 'café 👋' } }) + '\n');
    const splitAt = bytes.indexOf(0xc3) + 1; // between the two bytes of "é"
    const parts = await collect(streamResponse([bytes.slice(0, splitAt), bytes.slice(splitAt)]));
    expect(parts).toEqual(['café 👋']);
  });

  it('tolerates CRLF line endings and whitespace-only lines', async () => {
    const text = '\r\n' + JSON.stringify({ message: { content: 'ok' } }) + '\r\n   \n';
    expect(await collect(streamResponse([text]))).toEqual(['ok']);
  });

  it('rejects when the server responds with an error status', async () => {
    const response = new Response('boom', { status: 502 });
    await expect(readChatStream(response, () => {})).rejects.toThrow('status 502');
  });
});
