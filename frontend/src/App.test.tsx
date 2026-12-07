import type { MouseEvent } from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { confirmAlert } from 'react-confirm-alert';
import App from './App';
import { CONVERSATION_KEY } from './hooks/useMessages';
import { callsWith, fakeBackend } from './test/fakeBackend';
import { ollamaChunks, toNdjson, streamResponse } from './test/ollamaStream';

vi.mock('react-confirm-alert', () => ({ confirmAlert: vi.fn() }));

const sendMessage = async (text: string) => {
  await userEvent.type(screen.getByPlaceholderText('Type your message here...'), text);
  await userEvent.click(screen.getByRole('button', { name: '' }));
};

describe('App', () => {
  const ID = '3f2c1b9e-8a4d-4c6e-9b1a-0d2e5f7a8c90';
  let fetchMock: ReturnType<typeof fakeBackend>;

  const useBackend = (backend: Parameters<typeof fakeBackend>[0] = {}) => {
    fetchMock = fakeBackend(backend);
    vi.stubGlobal('fetch', fetchMock);
  };

  beforeEach(() => {
    localStorage.setItem(CONVERSATION_KEY, ID);
    useBackend();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('streams the assistant reply from a mocked Ollama response', async () => {
    render(<App />);

    await sendMessage('Hi');

    expect(screen.getByPlaceholderText('Type your message here...')).toHaveValue('');
    expect(await screen.findByText('Hello there!')).toBeInTheDocument();
    expect(screen.getByText('Show reasoning')).toBeInTheDocument();
    expect(screen.getByText('Hi').closest('.justify-end')).not.toBeNull();
    await waitFor(() => expect(screen.queryByText('Thinking...')).not.toBeInTheDocument());
  });

  it('restores the stored conversation on load', async () => {
    useBackend({ history: [{ role: 'user', content: 'earlier' }, { role: 'assistant', content: 'reply' }] });
    render(<App />);

    expect(await screen.findByText('earlier')).toBeInTheDocument();
    expect(screen.getByText('reply')).toBeInTheDocument();
  });

  it('sends only the conversation id and the prompt', async () => {
    useBackend({ history: [{ role: 'user', content: 'earlier' }] });
    render(<App />);
    await screen.findByText('earlier');

    await sendMessage('next');

    await waitFor(() => expect(callsWith(fetchMock, 'POST')).toHaveLength(1));
    const [url, options] = callsWith(fetchMock, 'POST')[0];
    expect(url).toBe('/api/chat');
    expect(options!.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(options!.body as string)).toEqual({ conversationId: ID, prompt: 'next' });
  });

  it('shows the thinking indicator while waiting', async () => {
    let resolve!: (response: Response) => void;
    useBackend({ chat: () => new Promise<Response>((r) => { resolve = r; }) });
    render(<App />);

    await sendMessage('Hi');
    expect(screen.getByText('Thinking...')).toBeInTheDocument();

    resolve(streamResponse([toNdjson(ollamaChunks)]));
    await waitFor(() => expect(screen.queryByText('Thinking...')).not.toBeInTheDocument());
  });

  it('scrolls to the newest message as the reply streams in', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    render(<App />);
    const callsAfterMount = scroll.mock.calls.length;

    await sendMessage('Hi');
    await screen.findByText('Hello there!');

    expect(scroll.mock.calls.length).toBeGreaterThan(callsAfterMount);
    expect(scroll).toHaveBeenLastCalledWith({ behavior: 'smooth' });
    scroll.mockRestore();
  });

  it('ignores empty input', async () => {
    render(<App />);
    await userEvent.type(screen.getByPlaceholderText('Type your message here...'), '   ');
    await userEvent.click(screen.getByRole('button', { name: '' }));
    expect(callsWith(fetchMock, 'POST')).toHaveLength(0);
  });

  it('recovers when the request fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    useBackend({ chat: () => Promise.reject(new Error('network down')) });
    render(<App />);

    await sendMessage('Hi');

    await waitFor(() => expect(consoleError).toHaveBeenCalled());
    expect(screen.queryByText('Thinking...')).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText('Type your message here...')).toBeEnabled();
    consoleError.mockRestore();
  });

  it('clears the chat after confirming a new chat', async () => {
    useBackend({ history: [{ role: 'user', content: 'old message' }] });
    render(<App />);
    expect(await screen.findByText('old message')).toBeInTheDocument();

    await userEvent.click(screen.getByTitle('New Chat'));
    const { buttons } = vi.mocked(confirmAlert).mock.calls[0][0];
    expect(buttons!.map((b) => b.label)).toEqual(['Yes, start new chat!', 'No']);

    act(() => buttons![0].onClick!({} as MouseEvent<HTMLButtonElement>));
    await waitFor(() => expect(screen.queryByText('old message')).not.toBeInTheDocument());
    expect(callsWith(fetchMock, 'DELETE')[0][0]).toBe(`/api/chat/${ID}`);
    expect(localStorage.getItem(CONVERSATION_KEY)).not.toBe(ID);
  });

  it('toggles dark mode from the sidebar', async () => {
    localStorage.setItem('darkMode', 'false');
    render(<App />);
    await userEvent.click(screen.getByTitle('Dark Mode'));
    expect(document.documentElement).toHaveClass('dark');
  });
});
