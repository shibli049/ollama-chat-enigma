package com.shibli049.ollamachat.controller;

import com.shibli049.ollamachat.TestcontainersConfiguration;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webtestclient.autoconfigure.AutoConfigureWebTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.reactive.server.WebTestClient;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureWebTestClient
@Import(TestcontainersConfiguration.class)
class ChatControllerIntegrationTest {

    private static final MockWebServer ollama = startServer();

    @Autowired
    private WebTestClient client;

    @DynamicPropertySource
    static void ollamaUrl(DynamicPropertyRegistry registry) {
        registry.add("spring.ai.ollama.base-url", () -> ollama.url("/").toString());
    }

    // The server is shared by every test: drop requests earlier tests left unread
    @BeforeEach
    void forgetEarlierRequests() throws InterruptedException {
        while (ollama.takeRequest(0, TimeUnit.SECONDS) != null) {
            // discard
        }
    }

    @AfterAll
    static void stopServer() throws IOException {
        ollama.shutdown();
    }

    @Test
    void streamsOllamaReplyAsNdjson() throws Exception {
        String id = newConversation();
        enqueueReply();

        String body = post(id, "Hi")
                .expectStatus().isOk()
                .expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_NDJSON)
                .expectBody(String.class)
                .returnResult().getResponseBody();

        assertThat(body).contains("</think>Hello", " there!", "\"done\":true");
        assertThat(ollama.takeRequest().getBody().readUtf8()).contains("\"content\":\"Hi\"");
    }

    @Test
    void remembersTheConversationInPostgres() throws Exception {
        String id = newConversation();
        enqueueReply();
        enqueueReply();
        post(id, "first").expectStatus().isOk().expectBody().returnResult();
        ollama.takeRequest();

        post(id, "second").expectStatus().isOk().expectBody().returnResult();

        assertThat(ollama.takeRequest().getBody().readUtf8())
                .contains("\"content\":\"first\"", "\"content\":\"<think>simple</think>Hello there!\"",
                        "\"content\":\"second\"");
        client.get().uri("/api/chat/{id}/messages", id).exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.length()").isEqualTo(4)
                .jsonPath("$[0].role").isEqualTo("user")
                .jsonPath("$[0].content").isEqualTo("first")
                .jsonPath("$[3].role").isEqualTo("assistant")
                .jsonPath("$[3].content").isEqualTo("<think>simple</think>Hello there!");
    }

    @Test
    void returnsNoMessagesForAnUnknownConversation() {
        client.get().uri("/api/chat/{id}/messages", newConversation()).exchange()
                .expectStatus().isOk()
                .expectBody().json("[]");
    }

    @Test
    void deletesAConversation() {
        String id = newConversation();
        enqueueReply();
        post(id, "Hi").expectStatus().isOk().expectBody().returnResult();

        client.delete().uri("/api/chat/{id}", id).exchange().expectStatus().isNoContent();

        client.get().uri("/api/chat/{id}/messages", id).exchange()
                .expectStatus().isOk()
                .expectBody().json("[]");
    }

    @Test
    void rejectsAMalformedConversationId() {
        post("not-a-uuid", "Hi").expectStatus().isBadRequest();
        client.get().uri("/api/chat/not-a-uuid/messages").exchange().expectStatus().isBadRequest();
        client.delete().uri("/api/chat/not-a-uuid").exchange().expectStatus().isBadRequest();
    }

    @Test
    void reportsAServerErrorWhenOllamaFails() {
        ollama.enqueue(new MockResponse().setResponseCode(404).setBody("{\"error\":\"model not found\"}"));

        post(newConversation(), "Hi").expectStatus().is5xxServerError();
    }

    private WebTestClient.ResponseSpec post(String conversationId, String prompt) {
        return client.post().uri("/api/chat")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue("{\"conversationId\":\"" + conversationId + "\",\"prompt\":\"" + prompt + "\"}")
                .exchange();
    }

    private static String newConversation() {
        return UUID.randomUUID().toString();
    }

    private static void enqueueReply() {
        try {
            ollama.enqueue(new MockResponse()
                    .setHeader("Content-Type", "application/x-ndjson")
                    .setBody(fixture()));
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private static MockWebServer startServer() {
        try {
            MockWebServer server = new MockWebServer();
            server.start();
            return server;
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String fixture() throws IOException {
        try (InputStream in = ChatControllerIntegrationTest.class.getClassLoader()
                .getResourceAsStream("ollama/chat-stream.ndjson")) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }
}
