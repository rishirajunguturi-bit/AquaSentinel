package com.aquasentinel.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record MlModerationRequest(
        @NotBlank String decision,
        @Size(max = 500) String note
) {}
