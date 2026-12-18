package com.aquasentinel.dto;

import java.time.Instant;

public record CoordinatorInvitationResponse(
        Long id,
        String email,
        String prefilledName,
        String assignedState,
        String assignedDistrict,
        Instant createdAt,
        Instant expiresAt,
        Instant usedAt,
        boolean revoked,
        String status,
        String inviteToken,
        String invitePath
) {}
