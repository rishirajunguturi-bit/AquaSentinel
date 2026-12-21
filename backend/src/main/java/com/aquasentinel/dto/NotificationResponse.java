package com.aquasentinel.dto;

import com.aquasentinel.entity.NotificationPriority;
import java.time.Instant;

public record NotificationResponse(
        Long id,
        Long userId,
        String message,
        boolean read,
        String type,
        NotificationPriority priority,
        Instant createdAt,
        Instant updatedAt,
        Long issueId,
        Long workOrderId
) {}
