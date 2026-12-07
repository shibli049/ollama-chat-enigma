package com.shibli049.ollamachat.controller;

import com.shibli049.ollamachat.model.ChatRequest;
import com.shibli049.ollamachat.model.ChatResponse;
import com.shibli049.ollamachat.model.Message;
import com.shibli049.ollamachat.service.OllamaService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;

import java.util.List;

@CrossOrigin(origins = "http://localhost:5174", allowedHeaders = "*", methods = {RequestMethod.POST, RequestMethod.OPTIONS})
@RestController
@RequestMapping("/api/chat")
public class ChatController {
    
    private final OllamaService ollamaService;
    
    public ChatController(OllamaService ollamaService) {
        this.ollamaService = ollamaService;
    }
    
    @PostMapping(produces = MediaType.APPLICATION_NDJSON_VALUE)
    public Flux<ChatResponse> chat(@RequestBody ChatRequest request) {
        return ollamaService.chat(request);
    }

    @GetMapping("/{conversationId}/messages")
    public List<Message> history(@PathVariable String conversationId) {
        return ollamaService.history(conversationId);
    }

    @DeleteMapping("/{conversationId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String conversationId) {
        ollamaService.delete(conversationId);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ProblemDetail badRequest(IllegalArgumentException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage());
    }
}
