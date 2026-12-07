package com.shibli049.ollamachat.model;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Data;

@Data
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ChatRequest {
    private String model = "deepseek-r1:1.5b";
    private String conversationId;
    private String prompt;
    private boolean stream = true;
}
