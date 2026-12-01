package com.shibli049.ollamachat.service;

import com.shibli049.ollamachat.model.ChatRequest;
import com.shibli049.ollamachat.model.ChatResponse;
import com.shibli049.ollamachat.model.Message;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Flux;

import java.util.ArrayList;
import java.util.List;

@Service
public class OllamaService {
    static final int MAX_HISTORY_SIZE = 100;

    private final WebClient webClient;

    public OllamaService(WebClient ollamaWebClient) {
        this.webClient = ollamaWebClient;
    }

    /**
     * Sends the chat history plus the new prompt to Ollama and streams the reply.
     * The caller sends prior history only; the prompt is appended here exactly once.
     */
    public Flux<ChatResponse> chat(ChatRequest request) {
        List<Message> history = request.getMessages() == null ? List.of() : request.getMessages();
        int from = Math.max(0, history.size() - MAX_HISTORY_SIZE);

        List<Message> messages = new ArrayList<>(history.subList(from, history.size()));
        messages.add(new Message("user", request.getPrompt()));

        ChatRequest ollamaRequest = new ChatRequest();
        ollamaRequest.setModel(request.getModel());
        ollamaRequest.setStream(request.isStream());
        ollamaRequest.setMessages(messages);

        return webClient.post()
                .uri("/api/chat")
                .bodyValue(ollamaRequest)
                .retrieve()
                .bodyToFlux(ChatResponse.class);
    }
}
