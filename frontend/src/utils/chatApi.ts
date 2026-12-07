import type { Message } from '../types';

/** The stored user and assistant messages of a conversation, oldest first. */
export async function fetchHistory(conversationId: string): Promise<Message[]> {
  const response = await fetch(`/api/chat/${conversationId}/messages`);
  if (!response.ok) {
    throw new Error(`Loading chat history failed with status ${response.status}`);
  }
  return response.json();
}

export async function deleteConversation(conversationId: string): Promise<void> {
  const response = await fetch(`/api/chat/${conversationId}`, { method: 'DELETE' });
  if (!response.ok) {
    throw new Error(`Deleting the chat failed with status ${response.status}`);
  }
}
