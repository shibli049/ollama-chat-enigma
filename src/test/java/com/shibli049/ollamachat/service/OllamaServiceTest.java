package com.shibli049.ollamachat.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shibli049.ollamachat.model.ChatRequest;
import com.shibli049.ollamachat.model.ChatResponse;
import com.shibli049.ollamachat.model.Message;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.RecordedRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import reactor.test.StepVerifier;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

class OllamaServiceTest {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockWebServer ollama;
    private OllamaService service;

    @BeforeEach
    void setUp() throws IOException {
        ollama = new MockWebServer();
        ollama.start();
        WebClient client = WebClient.builder().baseUrl(ollama.url("/").toString()).build();
        service = new OllamaService(client);
    }

    @AfterEach
    void tearDown() throws IOException {
        ollama.shutdown();
    }

    @Test
    void streamsEveryChunkFromOllama() throws Exception {
        enqueueStream();

        StepVerifier.create(service.chat(request("Hi", new ArrayList<>())))
                .assertNext(r -> assertThat(r.getMessage().getContent()).isEqualTo("<think>simple"))
                .assertNext(r -> assertThat(r.getMessage().getContent()).isEqualTo("</think>Hello"))
                .assertNext(r -> assertThat(r.getMessage().getContent()).isEqualTo(" there!"))
                .assertNext(r -> {
                    assertThat(r.isDone()).isTrue();
                    assertThat(r.getModel()).isEqualTo("deepseek-r1:1.5b");
                })
                .verifyComplete();
    }

    @Test
    void postsHistoryWithPromptAppendedOnce() throws Exception {
        enqueueStream();
        List<Message> history = new ArrayList<>(List.of(
                new Message("user", "first"),
                new Message("assistant", "reply")));

        service.chat(request("second", history)).blockLast();

        RecordedRequest recorded = ollama.takeRequest();
        assertThat(recorded.getPath()).isEqualTo("/api/chat");
        JsonNode sent = body(recorded);
        JsonNode messages = sent.get("messages");
        assertThat(messages).hasSize(3);
        assertThat(messages.get(2).get("role").asText()).isEqualTo("user");
        assertThat(messages.get(2).get("content").asText()).isEqualTo("second");
        assertThat(sent.get("model").asText()).isEqualTo("deepseek-r1:1.5b");
        assertThat(sent.get("stream").asBoolean()).isTrue();
        assertThat(sent.has("prompt")).as("prompt is folded into messages, not sent to Ollama").isFalse();
    }

    @Test
    void doesNotMutateCallersHistory() throws Exception {
        enqueueStream();
        List<Message> history = new ArrayList<>(List.of(new Message("user", "first")));

        service.chat(request("second", history)).blockLast();

        assertThat(history).hasSize(1);
    }

    @Test
    void keepsOnlyTheMostRecentHistory() throws Exception {
        enqueueStream();
        List<Message> history = new ArrayList<>();
        IntStream.range(0, 150).forEach(i -> history.add(new Message("user", "m" + i)));

        service.chat(request("latest", history)).blockLast();

        JsonNode messages = body(ollama.takeRequest()).get("messages");
        assertThat(messages).hasSize(OllamaService.MAX_HISTORY_SIZE + 1);
        assertThat(messages.get(0).get("content").asText()).isEqualTo("m50");
        assertThat(messages.get(messages.size() - 1).get("content").asText()).isEqualTo("latest");
    }

    @ParameterizedTest(name = "{0} history messages -> keeps {1}, oldest kept m{2}")
    @CsvSource({
            "99, 99, 0",
            "100, 100, 0",
            "101, 100, 1",
    })
    void trimsHistoryExactlyAtTheLimit(int historySize, int kept, int oldestKept) throws Exception {
        enqueueStream();
        List<Message> history = new ArrayList<>();
        IntStream.range(0, historySize).forEach(i -> history.add(new Message("user", "m" + i)));

        service.chat(request("latest", history)).blockLast();

        JsonNode messages = body(ollama.takeRequest()).get("messages");
        assertThat(messages).hasSize(kept + 1);
        assertThat(messages.get(0).get("content").asText()).isEqualTo("m" + oldestKept);
    }

    @Test
    void forwardsTheRequestedModelAndStreamFlag() throws Exception {
        enqueueStream();
        ChatRequest request = request("hi", new ArrayList<>());
        request.setModel("qwen2.5-coder:1.5b");
        request.setStream(false);

        service.chat(request).blockLast();

        JsonNode sent = body(ollama.takeRequest());
        assertThat(sent.get("model").asText()).isEqualTo("qwen2.5-coder:1.5b");
        assertThat(sent.get("stream").asBoolean()).isFalse();
    }

    @Test
    void treatsMissingHistoryAsEmpty() throws Exception {
        enqueueStream();

        service.chat(request("hello", null)).blockLast();

        JsonNode messages = body(ollama.takeRequest()).get("messages");
        assertThat(messages).hasSize(1);
        assertThat(messages.get(0).get("content").asText()).isEqualTo("hello");
    }

    @Test
    void propagatesOllamaErrors() {
        ollama.enqueue(new MockResponse().setResponseCode(500).setBody("{\"error\":\"model not found\"}"));

        StepVerifier.create(service.chat(request("hi", new ArrayList<>())))
                .expectError(WebClientResponseException.InternalServerError.class)
                .verify();
    }

    private ChatRequest request(String prompt, List<Message> history) {
        ChatRequest request = new ChatRequest();
        request.setPrompt(prompt);
        request.setMessages(history);
        return request;
    }

    private void enqueueStream() throws IOException {
        ollama.enqueue(new MockResponse()
                .setHeader("Content-Type", "application/x-ndjson")
                .setBody(fixture("ollama/chat-stream.ndjson")));
    }

    static String fixture(String path) throws IOException {
        try (InputStream in = OllamaServiceTest.class.getClassLoader().getResourceAsStream(path)) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private JsonNode body(RecordedRequest recorded) throws IOException {
        return objectMapper.readTree(recorded.getBody().readUtf8());
    }
}
