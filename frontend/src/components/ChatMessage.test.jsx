import { render, screen } from '@testing-library/react';
import { ChatMessage, CodeBlock } from './ChatMessage';

describe('ChatMessage', () => {
  it('renders a user message as markdown', () => {
    render(<ChatMessage message={{ role: 'user', content: 'hello **world**' }} />);
    expect(screen.getByText('world').tagName).toBe('STRONG');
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

  it('highlights fenced code with a language', () => {
    const { container } = render(
      <ChatMessage message={{ role: 'assistant', content: '```js\nconst x = 1;\n```' }} />
    );
    expect(container.querySelector('code.language-js')).not.toBeNull();
    expect(container.textContent).toContain('const x = 1;');
  });

  it('keeps inline code plain', () => {
    const { container } = render(<ChatMessage message={{ role: 'user', content: 'run `npm test`' }} />);
    const code = container.querySelector('code');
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
