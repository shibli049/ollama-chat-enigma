import { deleteConversation, fetchHistory } from './chatApi';

const ID = '3f2c1b9e-8a4d-4c6e-9b1a-0d2e5f7a8c90';

describe('chatApi', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('fetches the history of a conversation', async () => {
    const history = [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }];
    fetchMock.mockResolvedValue(Response.json(history));

    await expect(fetchHistory(ID)).resolves.toEqual(history);
    expect(fetchMock).toHaveBeenCalledWith(`/api/chat/${ID}/messages`);
  });

  it('rejects when the history cannot be loaded', async () => {
    fetchMock.mockResolvedValue(new Response('boom', { status: 500 }));
    await expect(fetchHistory(ID)).rejects.toThrow('Loading chat history failed with status 500');
  });

  it('deletes a conversation', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(deleteConversation(ID)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(`/api/chat/${ID}`, { method: 'DELETE' });
  });

  it('rejects when the conversation cannot be deleted', async () => {
    fetchMock.mockResolvedValue(new Response('bad', { status: 400 }));
    await expect(deleteConversation(ID)).rejects.toThrow('Deleting the chat failed with status 400');
  });
});
