package com.aquasentinel.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(
    name = "water_issue",
    indexes = {
        @Index(name = "idx_water_issue_status", columnList = "status"),
        @Index(name = "idx_water_issue_priority", columnList = "priority"),
        @Index(name = "idx_water_issue_category", columnList = "category"),
        @Index(name = "idx_water_issue_created_at", columnList = "created_at"),
        @Index(name = "idx_water_issue_reporter_id", columnList = "reporter_id"),
        @Index(name = "idx_water_issue_cat_lat_lng", columnList = "category, latitude, longitude")
    }
)
public class WaterIssue {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "reporter_id", nullable = false)
    private Long reporterId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "duplicate_of")
    private WaterIssue duplicateOf;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private IssueCategory category;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false, precision = 9, scale = 6)
    private BigDecimal latitude;

    @Column(nullable = false, precision = 9, scale = 6)
    private BigDecimal longitude;

    @Column(length = 500)
    private String address;

    @Column(length = 255)
    private String landmark;

    @Column(length = 50)
    private Priority severity;

    @Column(length = 50)
    private Priority priority;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 40)
    private IssueStatus status;

    @Column(name = "observed_at")
    private Instant observedAt;

    @Column(name = "reopen_count", nullable = false)
    private int reopenCount = 0;

    @Column(name = "ml_verification_status", length = 20)
    private String mlVerificationStatus;

    @Column(name = "ml_leak_probability")
    private Double mlLeakProbability;

    @Column(name = "ml_manual_review_required")
    private Boolean mlManualReviewRequired;

    @Column(name = "ml_model_version", length = 80)
    private String mlModelVersion;

    @Column(name = "ml_embedding", columnDefinition = "TEXT")
    private String mlEmbedding;

    @Column(name = "ml_moderation_status", length = 30)
    private String mlModerationStatus;

    @Column(name = "ml_moderated_by_id")
    private Long mlModeratedById;

    @Column(name = "ml_moderated_at")
    private Instant mlModeratedAt;

    @Column(name = "ml_moderation_note", length = 500)
    private String mlModerationNote;

    @Column(name = "ai_auto_assigned")
    private Boolean aiAutoAssigned = false;

    @Column(name = "ai_escalated")
    private Boolean aiEscalated = false;

    @Column(name = "ai_workflow_summary", length = 500)
    private String aiWorkflowSummary;

    @Version
    private Long version;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public Long getReporterId() { return reporterId; }
    public void setReporterId(Long reporterId) { this.reporterId = reporterId; }
    public WaterIssue getDuplicateOf() { return duplicateOf; }
    public void setDuplicateOf(WaterIssue duplicateOf) { this.duplicateOf = duplicateOf; }
    public IssueCategory getCategory() { return category; }
    public void setCategory(IssueCategory category) { this.category = category; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public BigDecimal getLatitude() { return latitude; }
    public void setLatitude(BigDecimal latitude) { this.latitude = latitude; }
    public BigDecimal getLongitude() { return longitude; }
    public void setLongitude(BigDecimal longitude) { this.longitude = longitude; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getLandmark() { return landmark; }
    public void setLandmark(String landmark) { this.landmark = landmark; }
    public Priority getSeverity() { return severity; }
    public void setSeverity(Priority severity) { this.severity = severity; }
    public Priority getPriority() { return priority; }
    public void setPriority(Priority priority) { this.priority = priority; }
    public IssueStatus getStatus() { return status; }
    public void setStatus(IssueStatus status) { this.status = status; }
    public Instant getObservedAt() { return observedAt; }
    public void setObservedAt(Instant observedAt) { this.observedAt = observedAt; }
    public int getReopenCount() { return reopenCount; }
    public void setReopenCount(int reopenCount) { this.reopenCount = reopenCount; }
    public Long getVersion() { return version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public String getMlVerificationStatus() { return mlVerificationStatus; }
    public void setMlVerificationStatus(String mlVerificationStatus) { this.mlVerificationStatus = mlVerificationStatus; }
    public Double getMlLeakProbability() { return mlLeakProbability; }
    public void setMlLeakProbability(Double mlLeakProbability) { this.mlLeakProbability = mlLeakProbability; }
    public boolean isMlManualReviewRequired() { return Boolean.TRUE.equals(mlManualReviewRequired); }
    public void setMlManualReviewRequired(Boolean mlManualReviewRequired) { this.mlManualReviewRequired = mlManualReviewRequired; }
    public String getMlModelVersion() { return mlModelVersion; }
    public void setMlModelVersion(String mlModelVersion) { this.mlModelVersion = mlModelVersion; }
    public String getMlEmbedding() { return mlEmbedding; }
    public void setMlEmbedding(String mlEmbedding) { this.mlEmbedding = mlEmbedding; }
    public String getMlModerationStatus() { return mlModerationStatus; }
    public void setMlModerationStatus(String mlModerationStatus) { this.mlModerationStatus = mlModerationStatus; }
    public Long getMlModeratedById() { return mlModeratedById; }
    public void setMlModeratedById(Long mlModeratedById) { this.mlModeratedById = mlModeratedById; }
    public Instant getMlModeratedAt() { return mlModeratedAt; }
    public void setMlModeratedAt(Instant mlModeratedAt) { this.mlModeratedAt = mlModeratedAt; }
    public String getMlModerationNote() { return mlModerationNote; }
    public void setMlModerationNote(String mlModerationNote) { this.mlModerationNote = mlModerationNote; }
    public boolean isAiAutoAssigned() { return Boolean.TRUE.equals(aiAutoAssigned); }
    public void setAiAutoAssigned(Boolean aiAutoAssigned) { this.aiAutoAssigned = Boolean.TRUE.equals(aiAutoAssigned); }
    public boolean isAiEscalated() { return Boolean.TRUE.equals(aiEscalated); }
    public void setAiEscalated(Boolean aiEscalated) { this.aiEscalated = Boolean.TRUE.equals(aiEscalated); }
    public String getAiWorkflowSummary() { return aiWorkflowSummary; }
    public void setAiWorkflowSummary(String aiWorkflowSummary) { this.aiWorkflowSummary = aiWorkflowSummary; }
}
