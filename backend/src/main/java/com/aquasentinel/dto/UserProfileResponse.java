package com.aquasentinel.dto;

import java.math.BigDecimal;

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
        String avatarUrl
) {}
