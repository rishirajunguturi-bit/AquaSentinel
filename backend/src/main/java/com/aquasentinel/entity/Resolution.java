package com.aquasentinel.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "resolution")
public class Resolution {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "work_order_id", nullable = false, unique = true)
    private WorkOrder workOrder;

    @Column(name = "repair_notes", nullable = false, columnDefinition = "TEXT")
    private String repairNotes;

    @Column(name = "resolved_at", nullable = false)
    private Instant resolvedAt;

    @Column(name = "before_evidence_url", length = 500)
    private String beforeEvidenceUrl;

    @Column(name = "evidence_url", nullable = false, length = 500)
    private String evidenceUrl;

    @Column(name = "verification_status", length = 32)
    private String verificationStatus = "PENDING_VERIFICATION";

    @Column(name = "verified_by_coordinator_id")
    private Long verifiedByCoordinatorId;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "rejection_reason", columnDefinition = "TEXT")
    private String rejectionReason;

    @Column(name = "submission_count", nullable = false)
    private int submissionCount = 1;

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
    public WorkOrder getWorkOrder() { return workOrder; }
    public void setWorkOrder(WorkOrder workOrder) { this.workOrder = workOrder; }
    public String getRepairNotes() { return repairNotes; }
    public void setRepairNotes(String repairNotes) { this.repairNotes = repairNotes; }
    public Instant getResolvedAt() { return resolvedAt; }
    public void setResolvedAt(Instant resolvedAt) { this.resolvedAt = resolvedAt; }
    public String getBeforeEvidenceUrl() { return beforeEvidenceUrl; }
    public void setBeforeEvidenceUrl(String beforeEvidenceUrl) { this.beforeEvidenceUrl = beforeEvidenceUrl; }
    public String getEvidenceUrl() { return evidenceUrl; }
    public void setEvidenceUrl(String evidenceUrl) { this.evidenceUrl = evidenceUrl; }
    public String getVerificationStatus() { return verificationStatus; }
    public void setVerificationStatus(String verificationStatus) { this.verificationStatus = verificationStatus; }
    public Long getVerifiedByCoordinatorId() { return verifiedByCoordinatorId; }
    public void setVerifiedByCoordinatorId(Long verifiedByCoordinatorId) { this.verifiedByCoordinatorId = verifiedByCoordinatorId; }
    public Instant getVerifiedAt() { return verifiedAt; }
    public void setVerifiedAt(Instant verifiedAt) { this.verifiedAt = verifiedAt; }
    public String getRejectionReason() { return rejectionReason; }
    public void setRejectionReason(String rejectionReason) { this.rejectionReason = rejectionReason; }
    public int getSubmissionCount() { return submissionCount; }
    public void setSubmissionCount(int submissionCount) { this.submissionCount = submissionCount; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
