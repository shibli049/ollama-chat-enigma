import { useState, useRef, useEffect, type SyntheticEvent } from 'react';
import { confirmAlert } from 'react-confirm-alert';
import 'react-confirm-alert/src/react-confirm-alert.css';
import './custom-react-confirm-alert.css';
import { Sidebar } from './components/Sidebar';
import { ChatMessage } from './components/ChatMessage';
import { ChatInput } from './components/ChatInput';
import { useMessages } from './hooks/useMessages';
import { useDarkMode } from './hooks/useDarkMode';
import { readChatStream } from './utils/chatStream';
import type { Message } from './types';

function App() {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { messages, setMessages, isLoading, setIsLoading, addMessage, clearMessages } = useMessages();
  const [isDark, setIsDark] = useDarkMode();

  const scrollToBottom = () => {
    // Stryker disable next-line OptionalChaining: the ref is attached before effects run
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = async (e: SyntheticEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    const userMessage: Message = { role: 'user', content: input, timestamp: Date.now() };
    addMessage(userMessage);
    setInput('');
    setIsLoading(true);

    let assistantMessage: Message = { role: 'assistant', content: '', timestamp: Date.now() };
    setMessages(prev => [...prev, assistantMessage]);

    try {
      // Prior history only: the backend appends the prompt as the new user turn.
      const chatHistory = messages.map(msg => ({
        role: msg.role,
        content: msg.content
      }));

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: input,
          messages: chatHistory
        }),
      });

      await readChatStream(response, (content) => {
        assistantMessage = { ...assistantMessage, content: assistantMessage.content + content };
        setMessages(prev => {
          const updated = prev.map((msg, i) => i === prev.length - 1 ? assistantMessage : msg);
          localStorage.setItem('chatMessages', JSON.stringify(updated));
          return updated;
        });
      });
    } catch (error) {
      // Stryker disable next-line StringLiteral: log label only
      console.error('Error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleNewChat = () => {
    // Stryker disable StringLiteral: dialog copy and styling
    confirmAlert({
      title: 'Start a New Chat?',
      message: "Are you sure you want to clear the chat? All messages will be lost.",
      overlayClassName: 'no-blur',
      buttons: [
        {
          label: 'Yes, start new chat!',
          onClick: clearMessages
        },
        {
          label: 'No'
        }
      ]
    });
    // Stryker restore StringLiteral
  };

  return (
    <div className="h-screen bg-gradient-to-br from-purple-400 via-pink-500 to-red-500 dark:from-gray-800 dark:via-gray-900 dark:to-black">
      <div className="flex h-full">
        <Sidebar 
          onNewChat={handleNewChat}
          isDark={isDark}
          setIsDark={setIsDark}
        />
        <div className="flex-1 flex flex-col bg-white dark:bg-gray-900 shadow-xl">
        <header className="bg-gradient-to-r from-indigo-600 to-blue-500 text-white p-6 shadow-md">
          <div className="flex flex-col items-center">
            <div className="relative">
                <h1 className="text-3xl font-bold">Arcane Chat Enigma</h1>
                <p className="text-xs absolute -bottom-4 right-1">by <a href="https://github.com/shibli049" className="text-yellow-300 hover:underline">shibli049</a></p>
                </div>
          </div>
        </header>
          <div className="flex flex-col flex-1 overflow-y-auto p-6 space-y-4">
            {messages.map((message, index) => (
              <ChatMessage key={index} message={message} />
            ))}
            {isLoading && (
              <div className="flex justify-center">
                <div className="w-full max-w-[60%]">
                  <div className="flex justify-start">
                    <div className="bg-gray-200 text-gray-800 rounded-lg p-4 shadow-sm">
                      Thinking...
                    </div>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
          <ChatInput 
            input={input}
            setInput={setInput}
            isLoading={isLoading}
            onSubmit={handleSubmit}
          />
          <div className="p-4 bg-gray-100 dark:bg-gray-800 border-t dark:border-gray-700">
            <footer className="text-gray-600 dark:text-gray-400 text-center">
              Powered by
              <a href="https://ollama.com/library/deepseek-r1" className="text-blue-500 hover:underline"> Deepseek </a>
              and
              <a href="https://ollama.com/" className="text-blue-500 hover:underline"> Ollama</a>
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
