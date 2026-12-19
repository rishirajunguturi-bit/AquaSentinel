package com.aquasentinel.dto;

import jakarta.validation.constraints.NotBlank;

public record VerificationRejectRequest(
        @NotBlank(message = "Rejection reason is required")
        String reason
) {}
