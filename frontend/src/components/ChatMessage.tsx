import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import type { ReactNode } from 'react';
import type { CodeProps } from 'react-markdown/lib/ast-to-react';
import { parseMessage } from '../utils/messageUtils';
import type { Message } from '../types';

// node is optional so CodeBlock can also be rendered outside react-markdown. react-markdown
// never sets style on code, and a code style would clash with SyntaxHighlighter's theme map.
type CodeBlockProps = Omit<CodeProps, 'node' | 'children' | 'style'> & {
  node?: CodeProps['node'];
  children?: ReactNode;
};

// Fenced blocks with a language get syntax highlighting; everything else stays plain <code>.
export function CodeBlock({ node, inline, className, children, ...props }: CodeBlockProps) {
  const match = className?.match(/language-(\w+)/);
  return !inline && match ? (
    <SyntaxHighlighter
      style={vscDarkPlus}
      language={match[1]}
      PreTag="div"
      {...props}
    >
      {String(children).replace(/\n$/, '')}
    </SyntaxHighlighter>
  ) : (
    <code className={className} {...props}>{children}</code>
  );
}

const markdownComponents = { code: CodeBlock };

export const ChatMessage = ({ message }: { message: Message }) => {
  const isUser = message.role === 'user';
  // Only model output carries <think> reasoning; user text is shown as typed.
  const { reasoning, answer } = isUser
    ? { reasoning: '', answer: message.content }
    : parseMessage(message.content);

  // Stryker disable all: Tailwind styling of the bubble, not behaviour
  const bubbleClass = isUser
    ? 'max-w-[75%] bg-blue-100 dark:bg-blue-900 border border-blue-200 dark:border-blue-800 text-gray-800 dark:text-gray-200 prose prose-sm dark:prose-invert'
    : 'w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200';
  const answerClass = isUser
    ? undefined
    : `prose prose-sm dark:prose-invert ${reasoning ? 'border-t dark:border-gray-700 pt-2' : ''}`;
  const bubbleClassName = `rounded-lg p-4 shadow-sm ${bubbleClass}`;
  // Stryker restore all

  return (
    <div className="flex justify-center">
      <div className="w-full max-w-[60%]">
        <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} w-full`}>
          <div className={bubbleClassName}>
            {reasoning && (
              <details className="mb-2 border rounded p-2 bg-gray-100 dark:bg-gray-700 dark:border-gray-600">
                <summary className="cursor-pointer font-bold">Show reasoning</summary>
                <ReactMarkdown
                  className="mt-2 text-sm text-gray-700 dark:text-gray-300"
                  components={markdownComponents}
                >
                  {reasoning}
                </ReactMarkdown>
              </details>
            )}
            <ReactMarkdown className={answerClass} components={markdownComponents}>
              {answer}
            </ReactMarkdown>
          </div>
        </div>
      </div>
    </div>
  );
};
