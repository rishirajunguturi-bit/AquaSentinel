package com.aquasentinel.dto;

import java.time.Instant;

public record ResolutionResponse(
        Long id,
        Long workOrderId,
        String repairNotes,
        Instant resolvedAt,
        String beforeEvidenceUrl,
        String evidenceUrl,
        String verificationStatus,
        Long verifiedByCoordinatorId,
        Instant verifiedAt,
        String rejectionReason,
        int submissionCount,
        Instant createdAt,
        String message
) {}
