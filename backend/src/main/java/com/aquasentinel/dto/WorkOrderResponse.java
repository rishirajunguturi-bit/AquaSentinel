package com.aquasentinel.dto;

import java.time.Instant;

public record WorkOrderResponse(
        Long id,
        Long issueId,
        Long technicianId,
        Long assignedBy,
        Instant dueAt,
        String status,
        Instant createdAt
) {}
