package com.aquasentinel.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class OverdueExplanationRequest {

    @NotBlank(message = "Explanation is required")
    @Size(min = 100, message = "Explanation must be at least 100 characters")
    private String explanation;

    public String getExplanation() { return explanation; }
    public void setExplanation(String explanation) { this.explanation = explanation; }
}
