package com.aquasentinel.entity;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Immutable audit record for each coordinator-verified fake leakage violation and warning/ban escalation.
 */
@Entity
@Table(
        name = "user_warnings",
        indexes = {
                @Index(name = "idx_user_warnings_user_id", columnList = "user_id"),
                @Index(name = "idx_user_warnings_issue_id", columnList = "issue_id")
        }
)
public class UserWarning {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "issue_id", nullable = false)
    private Long issueId;

    @Column(name = "issued_by_id", nullable = false)
    private Long issuedById;

    @Column(name = "strike_number", nullable = false)
    private int strikeNumber;

    @Column(name = "warning_level", nullable = false, length = 30)
    private String warningLevel;

    @Column(length = 500)
    private String reason;

    @Column(name = "ml_verification_status", length = 20)
    private String mlVerificationStatus;

    @Column(name = "ml_leak_probability")
    private Double mlLeakProbability;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
    }

    public Long getId() { return id; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public Long getIssueId() { return issueId; }
    public void setIssueId(Long issueId) { this.issueId = issueId; }
    public Long getIssuedById() { return issuedById; }
    public void setIssuedById(Long issuedById) { this.issuedById = issuedById; }
    public int getStrikeNumber() { return strikeNumber; }
    public void setStrikeNumber(int strikeNumber) { this.strikeNumber = strikeNumber; }
    public String getWarningLevel() { return warningLevel; }
    public void setWarningLevel(String warningLevel) { this.warningLevel = warningLevel; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getMlVerificationStatus() { return mlVerificationStatus; }
    public void setMlVerificationStatus(String mlVerificationStatus) { this.mlVerificationStatus = mlVerificationStatus; }
    public Double getMlLeakProbability() { return mlLeakProbability; }
    public void setMlLeakProbability(Double mlLeakProbability) { this.mlLeakProbability = mlLeakProbability; }
    public Instant getCreatedAt() { return createdAt; }
}
