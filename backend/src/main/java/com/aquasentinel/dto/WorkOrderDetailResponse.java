package com.aquasentinel.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record WorkOrderDetailResponse(
        Long id,
        Long issueId,
        Long technicianId,
        Long assignedBy,
        Instant dueAt,
        String status,
        Instant createdAt,
        IssueSummary issue,
        List<IssueResponse.MediaItem> media,
        List<IssueResponse.EventItem> timeline,
        ResolutionResponse resolution
) {
    public record IssueSummary(
            Long id,
            String category,
            String description,
            BigDecimal latitude,
            BigDecimal longitude,
            String address,
            String severity,
            String priority,
            String status
    ) {}
}
