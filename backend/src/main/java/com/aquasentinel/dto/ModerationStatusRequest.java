package com.aquasentinel.dto;

import com.aquasentinel.entity.AccountStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ModerationStatusRequest(
        @NotNull AccountStatus accountStatus,
        @Size(max = 500) String reason
) {}
