import type { MouseEvent } from 'react';
import type { Mock } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { confirmAlert } from 'react-confirm-alert';
import App from './App';
import type { Message } from './types';
import { ollamaChunks, toNdjson, streamResponse } from './test/ollamaStream';

vi.mock('react-confirm-alert', () => ({ confirmAlert: vi.fn() }));

const sendMessage = async (text: string) => {
  await userEvent.type(screen.getByPlaceholderText('Type your message here...'), text);
  await userEvent.click(screen.getByRole('button', { name: '' }));
};

describe('App', () => {
  let fetchMock: Mock;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('streams the assistant reply from a mocked Ollama response', async () => {
    fetchMock.mockResolvedValue(streamResponse([toNdjson(ollamaChunks)]));
    render(<App />);

    await sendMessage('Hi');

    expect(screen.getByPlaceholderText('Type your message here...')).toHaveValue('');
    expect(await screen.findByText('Hello there!')).toBeInTheDocument();
    expect(screen.getByText('Show reasoning')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Thinking...')).not.toBeInTheDocument());

    const saved = JSON.parse(localStorage.getItem('chatMessages')!) as Message[];
    expect(saved.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(saved[1].content).toBe('<think>simple</think>Hello there!');
  });

  it('sends prior history and the prompt without duplicating the new turn', async () => {
    localStorage.setItem('chatMessages', JSON.stringify([
      { role: 'user', content: 'earlier', timestamp: 1 },
      { role: 'assistant', content: 'reply', timestamp: 2 },
    ]));
    fetchMock.mockResolvedValue(streamResponse([toNdjson(ollamaChunks)]));
    render(<App />);

    await sendMessage('next');

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/chat');
    expect(options.method).toBe('POST');
    expect(options.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(options.body)).toEqual({
      prompt: 'next',
      messages: [
        { role: 'user', content: 'earlier' },
        { role: 'assistant', content: 'reply' },
      ],
    });
  });

  it('shows the thinking indicator while waiting', async () => {
    let resolve!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise((r) => { resolve = r; }));
    render(<App />);

    await sendMessage('Hi');
    expect(screen.getByText('Thinking...')).toBeInTheDocument();

    resolve(streamResponse([toNdjson(ollamaChunks)]));
    await waitFor(() => expect(screen.queryByText('Thinking...')).not.toBeInTheDocument());
  });

  it('scrolls to the newest message as the reply streams in', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    fetchMock.mockResolvedValue(streamResponse([toNdjson(ollamaChunks)]));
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
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('recovers when the request fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockRejectedValue(new Error('network down'));
    render(<App />);

    await sendMessage('Hi');

    await waitFor(() => expect(consoleError).toHaveBeenCalled());
    expect(screen.queryByText('Thinking...')).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText('Type your message here...')).toBeEnabled();
    consoleError.mockRestore();
  });

  it('clears the chat after confirming a new chat', async () => {
    localStorage.setItem('chatMessages', JSON.stringify([{ role: 'user', content: 'old message', timestamp: 1 }]));
    render(<App />);
    expect(await screen.findByText('old message')).toBeInTheDocument();

    await userEvent.click(screen.getByTitle('New Chat'));
    const { buttons } = vi.mocked(confirmAlert).mock.calls[0][0];
    expect(buttons!.map((b) => b.label)).toEqual(['Yes, start new chat!', 'No']);

    act(() => buttons![0].onClick!({} as MouseEvent<HTMLButtonElement>));
    await waitFor(() => expect(screen.queryByText('old message')).not.toBeInTheDocument());
    expect(localStorage.getItem('chatMessages')).toBeNull();
  });

  it('toggles dark mode from the sidebar', async () => {
    localStorage.setItem('darkMode', 'false');
    render(<App />);
    await userEvent.click(screen.getByTitle('Dark Mode'));
    expect(document.documentElement).toHaveClass('dark');
  });
});
