import { render, screen } from '@testing-library/react';
import { ChatMessage, CodeBlock } from './ChatMessage';

describe('ChatMessage', () => {
  it('renders a user message as markdown', () => {
    render(<ChatMessage message={{ role: 'user', content: 'hello **world**' }} />);
    expect(screen.getByText('world').tagName).toBe('STRONG');
  });

  it('aligns user messages right and assistant replies left', () => {
    render(
      <>
        <ChatMessage message={{ role: 'user', content: 'from me' }} />
        <ChatMessage message={{ role: 'assistant', content: 'from model' }} />
      </>
    );
    expect(screen.getByText('from me').closest('.justify-end')).not.toBeNull();
    expect(screen.getByText('from me').closest('.justify-start')).toBeNull();
    expect(screen.getByText('from model').closest('.justify-start')).not.toBeNull();
    expect(screen.getByText('from model').closest('.justify-end')).toBeNull();
  });

  it('shows think tags typed by the user as plain text', () => {
    const { container } = render(<ChatMessage message={{ role: 'user', content: 'what does <think>x</think> mean' }} />);
    expect(screen.queryByText('Show reasoning')).not.toBeInTheDocument();
    expect(container.textContent).toContain('x');
    expect(container.querySelector('details')).toBeNull();
  });

  it('renders a plain assistant reply without a reasoning block', () => {
    render(<ChatMessage message={{ role: 'assistant', content: 'plain reply' }} />);
    expect(screen.getByText('plain reply')).toBeInTheDocument();
    expect(screen.queryByText('Show reasoning')).not.toBeInTheDocument();
  });

  it('shows reasoning in a collapsible block separate from the answer', () => {
    render(<ChatMessage message={{ role: 'assistant', content: '<think>my plan</think>The answer' }} />);
    expect(screen.getByText('Show reasoning')).toBeInTheDocument();
    expect(screen.getByText('my plan').closest('details')).not.toBeNull();
    expect(screen.getByText('The answer').closest('details')).toBeNull();
  });

  it('omits the reasoning block when the think block is empty', () => {
    render(<ChatMessage message={{ role: 'assistant', content: '<think> </think>Only answer' }} />);
    expect(screen.queryByText('Show reasoning')).not.toBeInTheDocument();
    expect(screen.getByText('Only answer')).toBeInTheDocument();
  });

  it('syntax-highlights fenced code with a language', () => {
    const { container } = render(
      <ChatMessage message={{ role: 'assistant', content: '```js\nconst a = 1;\nconst b = 2;\n```' }} />
    );
    const code = container.querySelector('code.language-js')!;
    const keywords = [...code.querySelectorAll('.token')].filter((t) => t.textContent === 'const');
    expect(keywords).toHaveLength(2);
    // Only the final newline is trimmed; the line break between statements stays.
    expect(code.textContent).toBe('const a = 1;\nconst b = 2;');
  });

  it('leaves fenced code without a language unhighlighted', () => {
    const { container } = render(<ChatMessage message={{ role: 'assistant', content: '```\nplain block\n```' }} />);
    expect(container.querySelector('.token')).toBeNull();
    expect(container.textContent).toContain('plain block');
  });

  it('keeps inline code plain', () => {
    const { container } = render(<ChatMessage message={{ role: 'user', content: 'run `npm test`' }} />);
    const code = container.querySelector('code')!;
    expect(code.textContent).toBe('npm test');
    expect(code.className).toBe('');
  });
});

describe('CodeBlock', () => {
  it('renders inline code even when a language class is present', () => {
    render(<CodeBlock inline className="language-js">x</CodeBlock>);
    expect(screen.getByText('x').tagName).toBe('CODE');
  });
});
