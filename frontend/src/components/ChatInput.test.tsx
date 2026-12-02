import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChatInput } from './ChatInput';

const setup = (props = {}) => {
  const handlers = { setInput: vi.fn(), onSubmit: vi.fn((e) => e.preventDefault()) };
  render(<ChatInput input="" isLoading={false} {...handlers} {...props} />);
  return { ...handlers, textbox: screen.getByPlaceholderText('Type your message here...') };
};

describe('ChatInput', () => {
  it('reports typed text', async () => {
    const { setInput, textbox } = setup();
    await userEvent.type(textbox, 'a');
    expect(setInput).toHaveBeenCalledWith('a');
  });

  it('submits on Enter', () => {
    const { onSubmit, textbox } = setup({ input: 'hello' });
    fireEvent.keyDown(textbox, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('does not submit on Shift+Enter or for multiline input', () => {
    const { onSubmit, textbox } = setup({ input: 'line1\nline2' });
    fireEvent.keyDown(textbox, { key: 'Enter' });
    fireEvent.keyDown(textbox, { key: 'Enter', shiftKey: true });
    fireEvent.keyDown(textbox, { key: 'a' });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits via the send button', async () => {
    const { onSubmit } = setup({ input: 'hello' });
    await userEvent.click(screen.getByRole('button'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('disables input and button while loading', () => {
    const { textbox } = setup({ isLoading: true });
    expect(textbox).toBeDisabled();
    expect(screen.getByRole('button')).toBeDisabled();
  });
});
