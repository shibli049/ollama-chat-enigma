package com.shibli049.ollamachat.service;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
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
import org.springframework.ai.ollama.OllamaChatModel;
import org.springframework.ai.ollama.api.OllamaApi;
import org.springframework.ai.ollama.api.OllamaChatOptions;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import reactor.test.StepVerifier;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class OllamaServiceTest {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockWebServer ollama;
    private OllamaService service;

    @BeforeEach
    void setUp() throws IOException {
        ollama = new MockWebServer();
        ollama.start();
        OllamaApi api = OllamaApi.builder().baseUrl(ollama.url("/").toString()).build();
        OllamaChatModel chatModel = OllamaChatModel.builder()
                .ollamaApi(api)
                .options(OllamaChatOptions.builder().model("default-model").build())
                .build();
        service = new OllamaService(chatModel);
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
        assertThat(messages.get(2).get("role").asString()).isEqualTo("user");
        assertThat(messages.get(2).get("content").asString()).isEqualTo("second");
        assertThat(sent.get("model").asString()).isEqualTo("deepseek-r1:1.5b");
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
        assertThat(messages.get(0).get("content").asString()).isEqualTo("m50");
        assertThat(messages.get(messages.size() - 1).get("content").asString()).isEqualTo("latest");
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
        assertThat(messages.get(0).get("content").asString()).isEqualTo("m" + oldestKept);
    }

    @Test
    void forwardsTheRequestedModelAndStreamFlag() throws Exception {
        enqueueSingleReply();
        ChatRequest request = request("hi", new ArrayList<>());
        request.setModel("qwen2.5-coder:1.5b");
        request.setStream(false);

        service.chat(request).blockLast();

        JsonNode sent = body(ollama.takeRequest());
        assertThat(sent.get("model").asString()).isEqualTo("qwen2.5-coder:1.5b");
        assertThat(sent.get("stream").asBoolean()).isFalse();
    }

    @Test
    void returnsOneCompleteResponse_whenStreamingIsOff() throws Exception {
        enqueueSingleReply();
        ChatRequest request = request("hi", new ArrayList<>());
        request.setStream(false);

        StepVerifier.create(service.chat(request))
                .assertNext(r -> {
                    assertThat(r.getMessage().getRole()).isEqualTo("assistant");
                    assertThat(r.getMessage().getContent()).isEqualTo("<think>simple</think>Hello there!");
                    assertThat(r.getModel()).isEqualTo("deepseek-r1:1.5b");
                    assertThat(r.isDone()).isTrue();
                })
                .verifyComplete();
    }

    @Test
    void marksEveryStreamedChunkAsAssistantAndOnlyTheLastAsDone() throws Exception {
        enqueueStream();

        List<ChatResponse> chunks = service.chat(request("Hi", new ArrayList<>())).collectList().block();

        assertThat(chunks).extracting(r -> r.getMessage().getRole()).containsOnly("assistant");
        assertThat(chunks).extracting(ChatResponse::isDone).containsExactly(false, false, false, true);
    }

    @Test
    void keepsEachHistoryMessageRole() throws Exception {
        enqueueStream();
        List<Message> history = new ArrayList<>(List.of(
                new Message("system", "be brief"),
                new Message("user", "first"),
                new Message("assistant", "reply")));

        service.chat(request("second", history)).blockLast();

        JsonNode messages = body(ollama.takeRequest()).get("messages");
        assertThat(messages).extracting(m -> m.get("role").asString())
                .containsExactly("system", "user", "assistant", "user");
        assertThat(messages).extracting(m -> m.get("content").asString())
                .containsExactly("be brief", "first", "reply", "second");
    }

    @Test
    void rejectsAHistoryMessageWithAnUnknownRole() {
        List<Message> history = new ArrayList<>(List.of(new Message("narrator", "once upon a time")));

        assertThatThrownBy(() -> service.chat(request("hi", history)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("narrator");
        assertThat(ollama.getRequestCount()).isZero();
    }

    @Test
    void leavesThinkingInlineSoTheUiCanRenderIt() throws Exception {
        enqueueStream();

        service.chat(request("hi", new ArrayList<>())).blockLast();

        assertThat(body(ollama.takeRequest()).has("think"))
                .as("without a think flag Ollama keeps <think> tags in the content")
                .isFalse();
    }

    @Test
    void treatsMissingHistoryAsEmpty() throws Exception {
        enqueueStream();

        service.chat(request("hello", null)).blockLast();

        JsonNode messages = body(ollama.takeRequest()).get("messages");
        assertThat(messages).hasSize(1);
        assertThat(messages.get(0).get("content").asString()).isEqualTo("hello");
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

    private void enqueueSingleReply() throws IOException {
        ollama.enqueue(new MockResponse()
                .setHeader("Content-Type", "application/json")
                .setBody(fixture("ollama/chat-reply.json")));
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
