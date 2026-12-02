import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Sidebar } from './Sidebar';

describe('Sidebar', () => {
  it('starts a new chat', async () => {
    const onNewChat = vi.fn();
    render(<Sidebar onNewChat={onNewChat} isDark={false} setIsDark={vi.fn()} />);
    await userEvent.click(screen.getByTitle('New Chat'));
    expect(onNewChat).toHaveBeenCalled();
  });

  it('offers dark mode when light and toggles it', async () => {
    const setIsDark = vi.fn();
    render(<Sidebar onNewChat={vi.fn()} isDark={false} setIsDark={setIsDark} />);
    await userEvent.click(screen.getByTitle('Dark Mode'));
    expect(setIsDark).toHaveBeenCalledWith(true);
  });

  it('offers light mode when dark', async () => {
    const setIsDark = vi.fn();
    render(<Sidebar onNewChat={vi.fn()} isDark setIsDark={setIsDark} />);
    await userEvent.click(screen.getByTitle('Light Mode'));
    expect(setIsDark).toHaveBeenCalledWith(false);
  });
});
