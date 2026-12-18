package com.aquasentinel.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record WorkOrderDetailResponse(
        Long id,
        Long issueId,
        Long technicianId,
        Long assignedBy,
        Instant dueAt,
        String status,
        Instant createdAt,
        IssueSummary issue,
        ResolutionResponse resolution
) {
    public record IssueSummary(
            Long id,
            String category,
            String description,
            BigDecimal latitude,
            BigDecimal longitude,
            String address,
            String priority,
            String status
    ) {}
}
