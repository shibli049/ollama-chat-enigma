package com.shibli049.ollamachat.controller;

import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webtestclient.autoconfigure.AutoConfigureWebTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.reactive.server.WebTestClient;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureWebTestClient
class ChatControllerIntegrationTest {

    private static final MockWebServer ollama = startServer();

    @Autowired
    private WebTestClient client;

    @DynamicPropertySource
    static void ollamaUrl(DynamicPropertyRegistry registry) {
        registry.add("spring.ai.ollama.base-url", () -> ollama.url("/").toString());
    }

    @AfterAll
    static void stopServer() throws IOException {
        ollama.shutdown();
    }

    @Test
    void streamsOllamaReplyAsNdjson() throws Exception {
        ollama.enqueue(new MockResponse()
                .setHeader("Content-Type", "application/x-ndjson")
                .setBody(fixture()));

        String body = client.post().uri("/api/chat")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue("{\"prompt\":\"Hi\",\"messages\":[]}")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_NDJSON)
                .expectBody(String.class)
                .returnResult().getResponseBody();

        assertThat(body).contains("</think>Hello", " there!", "\"done\":true");
        assertThat(ollama.takeRequest().getBody().readUtf8()).contains("\"content\":\"Hi\"");
    }

    @Test
    void reportsAServerErrorWhenOllamaFails() {
        ollama.enqueue(new MockResponse().setResponseCode(404).setBody("{\"error\":\"model not found\"}"));

        client.post().uri("/api/chat")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue("{\"prompt\":\"Hi\",\"messages\":[]}")
                .exchange()
                .expectStatus().is5xxServerError();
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
