import { renderHook, act } from '@testing-library/react';
import { useDarkMode } from './useDarkMode';

// Answers only the dark-scheme query, so asking the wrong question reads as "not dark".
const mockSystemDark = (isDark: boolean) => {
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: isDark && query === '(prefers-color-scheme: dark)',
  }) as MediaQueryList);
};

describe('useDarkMode', () => {
  afterEach(() => vi.restoreAllMocks());

  it('uses the saved preference first', () => {
    mockSystemDark(false);
    localStorage.setItem('darkMode', 'true');
    const { result } = renderHook(() => useDarkMode());
    expect(result.current[0]).toBe(true);
    expect(document.documentElement).toHaveClass('dark');
  });

  it('falls back to the system preference', () => {
    mockSystemDark(true);
    const { result } = renderHook(() => useDarkMode());
    expect(result.current[0]).toBe(true);
  });

  it('toggles the dark class and saves the choice', () => {
    mockSystemDark(false);
    const { result } = renderHook(() => useDarkMode());
    expect(document.documentElement).not.toHaveClass('dark');

    act(() => result.current[1](true));
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('darkMode')).toBe('true');

    act(() => result.current[1](false));
    expect(document.documentElement).not.toHaveClass('dark');
    expect(localStorage.getItem('darkMode')).toBe('false');
  });
});
