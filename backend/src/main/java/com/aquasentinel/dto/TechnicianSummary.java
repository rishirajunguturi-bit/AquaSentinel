package com.aquasentinel.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record TechnicianSummary(
        Long id,
        String name,
        String baseAddress,
        BigDecimal baseLat,
        BigDecimal baseLng,
        boolean blocked,
        long activeWorkload,
        long completedCount,
        String accountStatus,
        String phone,
        List<PendingTaskItem> pendingTasks
) {
    public record PendingTaskItem(
            Long workOrderId,
            Long issueId,
            String category,
            String priority,
            String status,
            String address,
            String landmark,
            Instant dueAt
    ) {}

    public TechnicianSummary(Long id, String name, String baseAddress, BigDecimal baseLat, BigDecimal baseLng, boolean blocked) {
        this(id, name, baseAddress, baseLat, baseLng, blocked, 0L, 0L, "ACTIVE", null, List.of());
    }

    public TechnicianSummary(
            Long id,
            String name,
            String baseAddress,
            BigDecimal baseLat,
            BigDecimal baseLng,
            boolean blocked,
            long activeWorkload,
            String accountStatus
    ) {
        this(id, name, baseAddress, baseLat, baseLng, blocked, activeWorkload, 0L, accountStatus, null, List.of());
    }
}
