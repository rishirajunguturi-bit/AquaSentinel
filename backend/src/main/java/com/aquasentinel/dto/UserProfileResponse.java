package com.aquasentinel.dto;

import java.math.BigDecimal;
import java.util.List;

public record UserProfileResponse(
        Long id,
        String name,
        String email,
        String role,
        String phone,
        String baseAddress,
        BigDecimal baseLat,
        BigDecimal baseLng,
        boolean assignmentBlocked,
        String avatarUrl,
        boolean primaryCoordinator,
        String assignedState,
        String assignedDistrict,
        String accountStatus,
        String statusReason,
        int violationCount,
        boolean profileComplete,
        List<UserWarningResponse> warnings
) {}
