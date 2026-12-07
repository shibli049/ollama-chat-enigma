package com.shibli049.ollamachat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class OllamaChatApplicationTests {

    @Test
    void contextLoads() {
    }
}
