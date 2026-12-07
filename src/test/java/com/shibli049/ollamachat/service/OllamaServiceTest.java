package com.shibli049.ollamachat.service;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.shibli049.ollamachat.model.ChatRequest;
import com.shibli049.ollamachat.model.ChatResponse;
import com.shibli049.ollamachat.model.Message;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.session.CreateSessionRequest;
import org.springframework.ai.session.DefaultSessionService;
import org.springframework.ai.session.InMemorySessionRepository;
import org.springframework.ai.session.SessionService;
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
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class OllamaServiceTest {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockWebServer ollama;
    private SessionService sessions;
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
        sessions = DefaultSessionService.builder()
                .sessionRepository(InMemorySessionRepository.builder().build())
                .allowSystemMessages(true)
                .build();
        service = new OllamaService(chatModel, sessions);
    }

    @AfterEach
    void tearDown() throws IOException {
        ollama.shutdown();
    }

    private static final String ID = "3f2c1b9e-8a4d-4c6e-9b1a-0d2e5f7a8c90";
    private static final String OTHER_ID = "7d9e2a41-5b3c-4f8d-a6e0-1c2b3d4e5f60";

    @Test
    void streamsEveryChunkFromOllama() throws Exception {
        enqueueStream();

        StepVerifier.create(service.chat(request(ID, "Hi")))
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
    void storesThePromptAndTheWholeStreamedReply() throws Exception {
        enqueueStream();

        service.chat(request(ID, "Hi")).blockLast();

        assertThat(service.history(ID)).containsExactly(
                new Message("user", "Hi"),
                new Message("assistant", "<think>simple</think>Hello there!"));
    }

    @Test
    void sendsTheStoredConversationBeforeThePrompt() throws Exception {
        enqueueStream();
        enqueueStream();
        service.chat(request(ID, "first")).blockLast();
        ollama.takeRequest();

        service.chat(request(ID, "second")).blockLast();

        JsonNode sent = body(ollama.takeRequest());
        assertThat(sent.get("messages")).extracting(m -> m.get("role").asString())
                .containsExactly("user", "assistant", "user");
        assertThat(sent.get("messages")).extracting(m -> m.get("content").asString())
                .containsExactly("first", "<think>simple</think>Hello there!", "second");
        assertThat(sent.get("model").asString()).isEqualTo("deepseek-r1:1.5b");
        assertThat(sent.get("stream").asBoolean()).isTrue();
        assertThat(sent.has("prompt")).as("prompt is folded into messages, not sent to Ollama").isFalse();
    }

    @Test
    void keepsConversationsApart() throws Exception {
        enqueueStream();
        enqueueStream();
        service.chat(request(ID, "mine")).blockLast();
        ollama.takeRequest();

        service.chat(request(OTHER_ID, "yours")).blockLast();

        JsonNode messages = body(ollama.takeRequest()).get("messages");
        assertThat(messages).hasSize(1);
        assertThat(messages.get(0).get("content").asString()).isEqualTo("yours");
        assertThat(service.history(ID)).extracting(Message::getContent).first().isEqualTo("mine");
    }

    @Test
    void treatsAnUppercaseIdAsTheSameConversation() throws Exception {
        enqueueStream();

        service.chat(request(ID.toUpperCase(), "Hi")).blockLast();

        assertThat(service.history(ID)).hasSize(2);
    }

    // Stored messages alternate user (even) and assistant (odd). The window never starts
    // on an assistant reply: it reaches back to that reply's user turn, so 101 stored
    // messages still send all 101.
    @ParameterizedTest(name = "{0} stored messages -> sends {1}, oldest sent m{2}")
    @CsvSource({
            "99, 99, 0",
            "100, 100, 0",
            "101, 101, 0",
            "102, 100, 2",
            "150, 100, 50",
    })
    void sendsOnlyTheMostRecentStoredMessages(int stored, int sent, int oldestSent) throws Exception {
        storeMessages(stored);
        enqueueStream();

        service.chat(request(ID, "latest")).blockLast();

        JsonNode messages = body(ollama.takeRequest()).get("messages");
        assertThat(messages).hasSize(sent + 1);
        assertThat(messages.get(0).get("content").asString()).isEqualTo("m" + oldestSent);
        assertThat(messages.get(messages.size() - 1).get("content").asString()).isEqualTo("latest");
    }

    @Test
    void forwardsTheRequestedModelAndStreamFlag() throws Exception {
        enqueueSingleReply();
        ChatRequest request = request(ID, "hi");
        request.setModel("qwen2.5-coder:1.5b");
        request.setStream(false);

        service.chat(request).blockLast();

        JsonNode sent = body(ollama.takeRequest());
        assertThat(sent.get("model").asString()).isEqualTo("qwen2.5-coder:1.5b");
        assertThat(sent.get("stream").asBoolean()).isFalse();
    }

    @Test
    void returnsAndStoresOneCompleteResponse_whenStreamingIsOff() throws Exception {
        enqueueSingleReply();
        ChatRequest request = request(ID, "hi");
        request.setStream(false);

        StepVerifier.create(service.chat(request))
                .assertNext(r -> {
                    assertThat(r.getMessage().getRole()).isEqualTo("assistant");
                    assertThat(r.getMessage().getContent()).isEqualTo("<think>simple</think>Hello there!");
                    assertThat(r.getModel()).isEqualTo("deepseek-r1:1.5b");
                    assertThat(r.isDone()).isTrue();
                })
                .verifyComplete();
        assertThat(service.history(ID)).extracting(Message::getContent)
                .containsExactly("hi", "<think>simple</think>Hello there!");
    }

    @Test
    void marksEveryStreamedChunkAsAssistantAndOnlyTheLastAsDone() throws Exception {
        enqueueStream();

        List<ChatResponse> chunks = service.chat(request(ID, "Hi")).collectList().block();

        assertThat(chunks).extracting(r -> r.getMessage().getRole()).containsOnly("assistant");
        assertThat(chunks).extracting(ChatResponse::isDone).containsExactly(false, false, false, true);
    }

    @Test
    void leavesThinkingInlineSoTheUiCanRenderIt() throws Exception {
        enqueueStream();

        service.chat(request(ID, "hi")).blockLast();

        assertThat(body(ollama.takeRequest()).has("think"))
                .as("without a think flag Ollama keeps <think> tags in the content")
                .isFalse();
    }

    @Test
    void propagatesOllamaErrors() {
        ollama.enqueue(new MockResponse().setResponseCode(500).setBody("{\"error\":\"model not found\"}"));

        StepVerifier.create(service.chat(request(ID, "hi")))
                .expectError(WebClientResponseException.InternalServerError.class)
                .verify();
    }

    @ParameterizedTest
    @CsvSource(value = {"NULL", "not-a-uuid", "''"}, nullValues = "NULL")
    void rejectsAMissingOrMalformedConversationId(String conversationId) {
        assertThatThrownBy(() -> service.chat(request(conversationId, "hi")))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.history(conversationId)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.delete(conversationId)).isInstanceOf(IllegalArgumentException.class);
        assertThat(ollama.getRequestCount()).isZero();
    }

    @Test
    void namesTheMissingConversationId() {
        assertThatThrownBy(() -> service.chat(request(null, "hi")))
                .hasMessage("conversationId is required");
    }

    @Test
    void hasNoHistoryForAnUnknownConversation() {
        assertThat(service.history(UUID.randomUUID().toString())).isEmpty();
    }

    @Test
    void leavesSystemMessagesOutOfTheHistory() {
        sessions.create(CreateSessionRequest.builder().id(ID).build());
        sessions.appendMessage(ID, new SystemMessage("be brief"));
        sessions.appendMessage(ID, new UserMessage("hi"));
        sessions.appendMessage(ID, new AssistantMessage("hello"));

        assertThat(service.history(ID)).containsExactly(
                new Message("user", "hi"),
                new Message("assistant", "hello"));
    }

    @Test
    void deletesAConversation() throws Exception {
        enqueueStream();
        service.chat(request(ID, "Hi")).blockLast();

        service.delete(ID.toUpperCase());

        assertThat(service.history(ID)).isEmpty();
        assertThat(sessions.findById(ID)).isNull();
    }

    private void storeMessages(int count) {
        sessions.create(CreateSessionRequest.builder().id(ID).build());
        IntStream.range(0, count).forEach(i -> sessions.appendMessage(ID,
                i % 2 == 0 ? new UserMessage("m" + i) : new AssistantMessage("m" + i)));
    }

    private ChatRequest request(String conversationId, String prompt) {
        ChatRequest request = new ChatRequest();
        request.setConversationId(conversationId);
        request.setPrompt(prompt);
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
