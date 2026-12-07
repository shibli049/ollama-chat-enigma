import { renderHook, act, waitFor } from '@testing-library/react';
import { CONVERSATION_KEY, useMessages } from './useMessages';
import { callsWith, fakeBackend } from '../test/fakeBackend';

const ID = '3f2c1b9e-8a4d-4c6e-9b1a-0d2e5f7a8c90';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('useMessages', () => {
  let fetchMock: ReturnType<typeof fakeBackend>;

  const useBackend = (backend: Parameters<typeof fakeBackend>[0] = {}) => {
    fetchMock = fakeBackend(backend);
    vi.stubGlobal('fetch', fetchMock);
  };

  // Renders the hook and lets the history request settle, so its state update happens inside act
  const renderLoaded = async () => {
    const hook = renderHook(() => useMessages());
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    return hook;
  };

  beforeEach(() => useBackend());

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('starts a new conversation and saves its id when none is stored', async () => {
    const { result } = await renderLoaded();

    expect(result.current.conversationId).toMatch(UUID);
    expect(localStorage.getItem(CONVERSATION_KEY)).toBe(result.current.conversationId);
    expect(result.current.messages).toEqual([]);
    expect(result.current.isLoading).toBe(false);
  });

  it('continues the stored conversation and loads its history', async () => {
    localStorage.setItem(CONVERSATION_KEY, ID);
    useBackend({ history: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }] });

    const { result } = renderHook(() => useMessages());

    expect(result.current.conversationId).toBe(ID);
    await waitFor(() => expect(result.current.messages).toHaveLength(2));
    expect(result.current.messages.map((m) => m.content)).toEqual(['hi', 'hello']);
    expect(fetchMock).toHaveBeenCalledWith(`/api/chat/${ID}/messages`);
  });

  it('puts the history before messages sent while it loaded', async () => {
    localStorage.setItem(CONVERSATION_KEY, ID);
    useBackend({ history: [{ role: 'user', content: 'earlier' }] });

    const { result } = renderHook(() => useMessages());
    act(() => result.current.addMessage({ role: 'user', content: 'now' }));

    await waitFor(() => expect(result.current.messages.map((m) => m.content)).toEqual(['earlier', 'now']));
  });

  it('logs and shows an empty chat when the history cannot be loaded', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    const { result } = renderHook(() => useMessages());

    await waitFor(() => expect(consoleError).toHaveBeenCalled());
    expect(result.current.messages).toEqual([]);
  });

  it('appends messages in order', async () => {
    const { result } = await renderLoaded();
    act(() => result.current.addMessage({ role: 'user', content: 'first' }));
    act(() => result.current.addMessage({ role: 'assistant', content: 'second' }));
    expect(result.current.messages.map((m) => m.content)).toEqual(['first', 'second']);
  });

  it('deletes the conversation and starts a new one when cleared', async () => {
    localStorage.setItem(CONVERSATION_KEY, ID);
    const { result } = await renderLoaded();
    act(() => result.current.addMessage({ role: 'user', content: 'hi' }));

    act(() => result.current.clearMessages());

    expect(result.current.messages).toEqual([]);
    expect(result.current.conversationId).toMatch(UUID);
    expect(result.current.conversationId).not.toBe(ID);
    expect(localStorage.getItem(CONVERSATION_KEY)).toBe(result.current.conversationId);
    await waitFor(() => expect(callsWith(fetchMock, 'DELETE')).toHaveLength(1));
    expect(callsWith(fetchMock, 'DELETE')[0][0]).toBe(`/api/chat/${ID}`);
  });

  it('ignores history of a conversation cleared before it loaded', async () => {
    localStorage.setItem(CONVERSATION_KEY, ID);
    let answerOld!: (response: Response) => void;
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === `/api/chat/${ID}/messages`) return new Promise<Response>((resolve) => { answerOld = resolve; });
      return Promise.resolve(init?.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json([]));
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useMessages());
    act(() => result.current.clearMessages());
    await act(async () => answerOld(Response.json([{ role: 'user', content: 'old' }])));

    expect(result.current.messages).toEqual([]);
  });

  it('logs when the conversation cannot be deleted', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const deleteFailed = new Error('offline');
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) =>
      init?.method === 'DELETE' ? Promise.reject(deleteFailed) : Promise.resolve(Response.json([]))));
    const { result } = await renderLoaded();

    act(() => result.current.clearMessages());

    await waitFor(() => expect(consoleError).toHaveBeenCalledWith(expect.any(String), deleteFailed));
    expect(result.current.messages).toEqual([]);
  });

  it('exposes the loading flag setter', async () => {
    const { result } = await renderLoaded();
    act(() => result.current.setIsLoading(true));
    expect(result.current.isLoading).toBe(true);
  });
});
