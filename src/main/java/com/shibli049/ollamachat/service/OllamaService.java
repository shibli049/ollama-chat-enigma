package com.shibli049.ollamachat.service;

import com.shibli049.ollamachat.model.ChatRequest;
import com.shibli049.ollamachat.model.ChatResponse;
import com.shibli049.ollamachat.model.Message;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.ollama.api.OllamaChatOptions;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.util.ArrayList;
import java.util.List;

@Service
public class OllamaService {
    static final int MAX_HISTORY_SIZE = 100;

    private static final String ASSISTANT = "assistant";
    private static final String DONE = "done";

    private final ChatModel chatModel;

    public OllamaService(ChatModel chatModel) {
        this.chatModel = chatModel;
    }

    /**
     * Sends the chat history plus the new prompt to Ollama and streams the reply.
     * The caller sends prior history only; the prompt is appended here exactly once.
     */
    public Flux<ChatResponse> chat(ChatRequest request) {
        Prompt prompt = new Prompt(messagesFor(request),
                OllamaChatOptions.builder().model(request.getModel()).build());

        if (request.isStream()) {
            return chatModel.stream(prompt).map(OllamaService::toResponse);
        }
        return Mono.fromCallable(() -> chatModel.call(prompt)).map(OllamaService::toResponse).flux();
    }

    private static List<org.springframework.ai.chat.messages.Message> messagesFor(ChatRequest request) {
        List<Message> history = request.getMessages() == null ? List.of() : request.getMessages();
        int from = Math.max(0, history.size() - MAX_HISTORY_SIZE);

        List<org.springframework.ai.chat.messages.Message> messages = new ArrayList<>();
        history.subList(from, history.size()).forEach(m -> messages.add(toSpringAi(m)));
        messages.add(new UserMessage(request.getPrompt()));
        return messages;
    }

    private static org.springframework.ai.chat.messages.Message toSpringAi(Message message) {
        return switch (message.getRole()) {
            case "user" -> new UserMessage(message.getContent());
            case ASSISTANT -> new AssistantMessage(message.getContent());
            case "system" -> new SystemMessage(message.getContent());
            default -> throw new IllegalArgumentException("Unsupported message role: " + message.getRole());
        };
    }

    private static ChatResponse toResponse(org.springframework.ai.chat.model.ChatResponse reply) {
        ChatResponse response = new ChatResponse();
        response.setModel(reply.getMetadata().getModel());
        response.setMessage(new Message(ASSISTANT, reply.getResult().getOutput().getText()));
        response.setDone(Boolean.TRUE.equals(reply.getMetadata().get(DONE)));
        return response;
    }
}
