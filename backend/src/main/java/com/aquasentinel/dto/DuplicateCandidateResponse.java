package com.aquasentinel.dto;

import java.time.Instant;

public record DuplicateCandidateResponse(
        Long id,
        String address,
        String status,
        Instant createdAt,
        double distanceMeters,
        boolean differentReporter,
        double visualSimilarityPercent,
        double combinedScore,
        String matchReason,
        String category
) {}
