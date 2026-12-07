import type { Message } from '../types';
import { ollamaChunks, streamResponse, toNdjson } from './ollamaStream';

interface FakeBackend {
  history?: Message[];
  chat?: () => Response | Promise<Response>;
}

/**
 * A fetch mock that answers like the backend: GET returns the stored history,
 * DELETE succeeds, and POST /api/chat streams the recorded Ollama reply.
 */
export function fakeBackend({ history = [], chat = () => streamResponse([toNdjson(ollamaChunks)]) }: FakeBackend = {}) {
  return vi.fn((_url: string, init?: RequestInit) => {
    switch (init?.method ?? 'GET') {
      case 'GET':
        return Promise.resolve(Response.json(history));
      case 'DELETE':
        return Promise.resolve(new Response(null, { status: 204 }));
      default:
        return Promise.resolve(chat());
    }
  });
}

/** The calls the mock received with the given HTTP method. */
export const callsWith = (fetchMock: ReturnType<typeof fakeBackend>, method: string) =>
  fetchMock.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === method);
