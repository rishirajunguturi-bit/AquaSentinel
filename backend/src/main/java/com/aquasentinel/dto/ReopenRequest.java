package com.aquasentinel.dto;

import jakarta.validation.constraints.NotBlank;

public class ReopenRequest {

    @NotBlank(message = "Reason is required to reopen an issue")
    private String reason;

    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
}
