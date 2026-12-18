package com.aquasentinel.dto;

import java.time.Instant;
import java.util.List;

public record AdminUserResponse(
        Long id,
        String name,
        String email,
        String role,
        boolean primaryCoordinator,
        String assignedState,
        String assignedDistrict,
        String accountStatus,
        String statusReason,
        int violationCount,
        Instant bannedAt,
        String phone,
        String baseAddress,
        boolean assignmentBlocked,
        Instant createdAt,
        List<UserWarningResponse> warnings
) {}
