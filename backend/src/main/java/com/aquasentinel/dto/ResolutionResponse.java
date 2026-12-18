package com.aquasentinel.dto;

import java.time.Instant;

public record ResolutionResponse(
        Long id,
        Long workOrderId,
        String repairNotes,
        Instant resolvedAt,
        String evidenceUrl,
        Instant createdAt
) {}
