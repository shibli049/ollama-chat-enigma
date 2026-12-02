import { renderHook, act } from '@testing-library/react';
import { useMessages } from './useMessages';
import type { Message } from '../types';

const stored = (): Message[] => JSON.parse(localStorage.getItem('chatMessages')!);

describe('useMessages', () => {
  it('starts empty when nothing is stored', () => {
    const { result } = renderHook(() => useMessages());
    expect(result.current.messages).toEqual([]);
    expect(result.current.isLoading).toBe(false);
  });

  it('loads saved messages from localStorage', () => {
    const saved = [{ role: 'user', content: 'hi', timestamp: 1 }];
    localStorage.setItem('chatMessages', JSON.stringify(saved));
    const { result } = renderHook(() => useMessages());
    expect(result.current.messages).toEqual(saved);
  });

  it('adds messages sorted by timestamp and persists them', () => {
    const { result } = renderHook(() => useMessages());
    act(() => result.current.addMessage({ role: 'user', content: 'later', timestamp: 20 }));
    act(() => result.current.addMessage({ role: 'user', content: 'earlier', timestamp: 10 }));
    expect(result.current.messages.map((m) => m.content)).toEqual(['earlier', 'later']);
    expect(stored().map((m) => m.content)).toEqual(['earlier', 'later']);
  });

  it('stamps messages that have no timestamp', () => {
    const { result } = renderHook(() => useMessages());
    act(() => result.current.addMessage({ role: 'user', content: 'x' }));
    expect(result.current.messages[0].timestamp).toEqual(expect.any(Number));
  });

  it('clears messages and storage', () => {
    localStorage.setItem('chatMessages', JSON.stringify([{ role: 'user', content: 'hi', timestamp: 1 }]));
    const { result } = renderHook(() => useMessages());
    act(() => result.current.clearMessages());
    expect(result.current.messages).toEqual([]);
    expect(localStorage.getItem('chatMessages')).toBeNull();
  });

  it('exposes the loading flag setter', () => {
    const { result } = renderHook(() => useMessages());
    act(() => result.current.setIsLoading(true));
    expect(result.current.isLoading).toBe(true);
  });
});
