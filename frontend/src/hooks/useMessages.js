import { useState, useEffect } from 'react';

export const useMessages = () => {
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  // Stryker disable ArrayDeclaration: any constant dependency list still runs once on mount
  useEffect(() => {
    const storedMessages = localStorage.getItem('chatMessages');
    if (storedMessages) setMessages(JSON.parse(storedMessages));
  }, []);
  // Stryker restore ArrayDeclaration

  const addMessage = (message) => {
    if (!message.timestamp) {
      message.timestamp = Date.now();
    }
    const updatedMessages = [...messages, message].sort((a, b) => a.timestamp - b.timestamp);
    setMessages(updatedMessages);
    localStorage.setItem('chatMessages', JSON.stringify(updatedMessages));
  };

  const clearMessages = () => {
    setMessages([]);
    localStorage.removeItem('chatMessages');
  };

  return {
    messages,
    setMessages,
    isLoading,
    setIsLoading,
    addMessage,
    clearMessages
  };
};
