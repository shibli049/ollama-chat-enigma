import { useState, useEffect } from 'react';
import type { Message } from '../types';
import { deleteConversation, fetchHistory } from '../utils/chatApi';

export const CONVERSATION_KEY = 'conversationId';

const startConversation = () => {
  const id = crypto.randomUUID();
  localStorage.setItem(CONVERSATION_KEY, id);
  return id;
};

const currentConversation = () => localStorage.getItem(CONVERSATION_KEY) ?? startConversation();

export const useMessages = () => {
  const [conversationId, setConversationId] = useState(currentConversation);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // The backend stores the conversation; show it again after a reload. History goes
  // before anything sent while it loaded.
  useEffect(() => {
    let current = true;
    // Stryker disable StringLiteral: log label only
    fetchHistory(conversationId)
      .then((history) => {
        if (current) setMessages((prev) => [...history, ...prev]);
      })
      .catch((error) => console.error('Could not load chat history:', error));
    // Stryker restore StringLiteral
    return () => {
      current = false;
    };
  }, [conversationId]);

  const addMessage = (message: Message) => {
    setMessages((prev) => [...prev, message]);
  };

  const clearMessages = () => {
    // Stryker disable StringLiteral: log label only
    deleteConversation(conversationId)
      .catch((error) => console.error('Could not delete chat:', error));
    // Stryker restore StringLiteral
    setConversationId(startConversation());
    setMessages([]);
  };

  return {
    conversationId,
    messages,
    setMessages,
    isLoading,
    setIsLoading,
    addMessage,
    clearMessages
  };
};
