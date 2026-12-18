package com.aquasentinel.dto;

import java.time.Instant;

public record UserWarningResponse(
        Long id,
        Long userId,
        Long issueId,
        Long issuedById,
        int strikeNumber,
        String warningLevel,
        String reason,
        String mlVerificationStatus,
        Double mlLeakProbability,
        Instant createdAt
) {}
