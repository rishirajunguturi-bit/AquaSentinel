package com.aquasentinel.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class CoordinatorUpdateRequest {

    @NotBlank(message = "Update message is required")
    @Size(max = 500, message = "Update message must be 500 characters or fewer")
    private String message;

    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }
}
