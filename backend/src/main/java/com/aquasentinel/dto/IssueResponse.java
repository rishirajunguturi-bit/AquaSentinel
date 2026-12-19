package com.aquasentinel.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record IssueResponse(
        Long id,
        Long reporterId,
        String reporterName,
        String category,
        String description,
        BigDecimal latitude,
        BigDecimal longitude,
        String address,
        String landmark,
        String severity,
        String priority,
        String status,
        Instant observedAt,
        int reopenCount,
        Instant createdAt,
        Instant updatedAt,
        List<MediaItem> media,
        List<EventItem> timeline,
        FeedbackItem feedback,
        AssignmentItem activeAssignment,
        ResolutionItem resolution,
        String mlVerificationStatus,
        Double mlLeakProbability,
        boolean mlManualReviewRequired,
        String mlModelVersion,
        boolean supportsSeverityClassification,
        String severityModelNote,
        SuggestedPriorityItem suggestedPriority,
        String mlModerationStatus,
        String mlModerationNote,
        int reporterViolationCount,
        String reporterAccountStatus,
        boolean aiAutoAssigned,
        boolean aiEscalated,
        String aiWorkflowSummary
) {
    public record MediaItem(Long id, String fileUrl, String mediaType, Instant uploadedAt) {}
    public record EventItem(Long id, String oldStatus, String newStatus, String note, Instant createdAt) {}
    public record FeedbackItem(Long id, int cycle, int rating, String comment, Instant createdAt) {}
    public record AssignmentItem(Long workOrderId, Long technicianId, String technicianName, Instant dueAt, String status) {}
    public record ResolutionItem(Long id, String repairNotes, Instant resolvedAt, String evidenceUrl) {}
    public record SuggestedPriorityItem(String priority, int score, String summary, List<String> factors) {}
}
