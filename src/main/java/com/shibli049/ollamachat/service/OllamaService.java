package com.shibli049.ollamachat.service;

import com.shibli049.ollamachat.model.ChatRequest;
import com.shibli049.ollamachat.model.ChatResponse;
import com.shibli049.ollamachat.model.Message;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.MessageType;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.ollama.api.OllamaChatOptions;
import org.springframework.ai.session.EventFilter;
import org.springframework.ai.session.SessionService;
import org.springframework.ai.session.advisor.SessionAdvisors;
import org.springframework.ai.session.advisor.SessionMemoryAdvisor;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.util.List;
import java.util.UUID;

@Service
public class OllamaService {
    static final int MAX_HISTORY_SIZE = 100;

    private static final String ASSISTANT = "assistant";
    private static final String DONE = "done";

    private final ChatClient chatClient;
    private final SessionService sessions;

    public OllamaService(ChatModel chatModel, SessionService sessions) {
        this.sessions = sessions;
        this.chatClient = ChatClient.builder(chatModel)
                .defaultAdvisors(SessionMemoryAdvisor.builder(sessions)
                        .eventFilter(EventFilter.lastN(MAX_HISTORY_SIZE))
                        .build())
                .build();
    }

    /**
     * Streams Ollama's reply to the prompt. The conversation's last {@value #MAX_HISTORY_SIZE}
     * stored messages are sent as context, and the prompt and the whole reply are stored.
     */
    public Flux<ChatResponse> chat(ChatRequest request) {
        String conversationId = requireConversationId(request.getConversationId());
        ChatClient.ChatClientRequestSpec spec = chatClient.prompt()
                .user(request.getPrompt())
                .options(OllamaChatOptions.builder().model(request.getModel()))
                .advisors(SessionAdvisors.session(conversationId));

        if (request.isStream()) {
            return spec.stream().chatResponse().map(OllamaService::toResponse);
        }
        return Mono.fromCallable(() -> spec.call().chatResponse()).map(OllamaService::toResponse).flux();
    }

    /** The conversation's user and assistant messages, oldest first; empty for an unknown id. */
    public List<Message> history(String conversationId) {
        String id = requireConversationId(conversationId);
        if (sessions.findById(id) == null) {
            return List.of();
        }
        return sessions.getMessages(id).stream()
                .filter(m -> m.getMessageType() == MessageType.USER || m.getMessageType() == MessageType.ASSISTANT)
                .map(m -> new Message(m.getMessageType().getValue(), m.getText()))
                .toList();
    }

    public void delete(String conversationId) {
        sessions.delete(requireConversationId(conversationId));
    }

    private static String requireConversationId(String conversationId) {
        if (conversationId == null) {
            throw new IllegalArgumentException("conversationId is required");
        }
        return UUID.fromString(conversationId).toString();
    }

    private static ChatResponse toResponse(org.springframework.ai.chat.model.ChatResponse reply) {
        ChatResponse response = new ChatResponse();
        response.setModel(reply.getMetadata().getModel());
        response.setMessage(new Message(ASSISTANT, reply.getResult().getOutput().getText()));
        response.setDone(Boolean.TRUE.equals(reply.getMetadata().get(DONE)));
        return response;
    }
}
