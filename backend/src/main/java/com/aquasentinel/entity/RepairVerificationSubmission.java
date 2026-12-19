package com.aquasentinel.entity;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Audit trail record for every technician repair submission and coordinator verification decision.
 */
@Entity
@Table(
    name = "repair_verification_submission",
    indexes = {
        @Index(name = "idx_rvs_issue_id", columnList = "issue_id"),
        @Index(name = "idx_rvs_work_order_id", columnList = "work_order_id"),
        @Index(name = "idx_rvs_status", columnList = "verification_status")
    }
)
public class RepairVerificationSubmission {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "work_order_id", nullable = false)
    private WorkOrder workOrder;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "issue_id", nullable = false)
    private WaterIssue issue;

    @Column(name = "submission_number", nullable = false)
    private int submissionNumber = 1;

    @Column(name = "technician_id", nullable = false)
    private Long technicianId;

    @Column(name = "before_photo_url", nullable = false, length = 500)
    private String beforePhotoUrl;

    @Column(name = "after_photo_url", nullable = false, length = 500)
    private String afterPhotoUrl;

    @Column(name = "repair_notes", nullable = false, columnDefinition = "TEXT")
    private String repairNotes;

    @Column(name = "submitted_at", nullable = false)
    private Instant submittedAt;

    @Column(name = "verification_status", nullable = false, length = 32)
    private String verificationStatus = "PENDING_VERIFICATION";

    @Column(name = "coordinator_id")
    private Long coordinatorId;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "rejection_reason", columnDefinition = "TEXT")
    private String rejectionReason;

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
    public WaterIssue getIssue() { return issue; }
    public void setIssue(WaterIssue issue) { this.issue = issue; }
    public int getSubmissionNumber() { return submissionNumber; }
    public void setSubmissionNumber(int submissionNumber) { this.submissionNumber = submissionNumber; }
    public Long getTechnicianId() { return technicianId; }
    public void setTechnicianId(Long technicianId) { this.technicianId = technicianId; }
    public String getBeforePhotoUrl() { return beforePhotoUrl; }
    public void setBeforePhotoUrl(String beforePhotoUrl) { this.beforePhotoUrl = beforePhotoUrl; }
    public String getAfterPhotoUrl() { return afterPhotoUrl; }
    public void setAfterPhotoUrl(String afterPhotoUrl) { this.afterPhotoUrl = afterPhotoUrl; }
    public String getRepairNotes() { return repairNotes; }
    public void setRepairNotes(String repairNotes) { this.repairNotes = repairNotes; }
    public Instant getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(Instant submittedAt) { this.submittedAt = submittedAt; }
    public String getVerificationStatus() { return verificationStatus; }
    public void setVerificationStatus(String verificationStatus) { this.verificationStatus = verificationStatus; }
    public Long getCoordinatorId() { return coordinatorId; }
    public void setCoordinatorId(Long coordinatorId) { this.coordinatorId = coordinatorId; }
    public Instant getVerifiedAt() { return verifiedAt; }
    public void setVerifiedAt(Instant verifiedAt) { this.verifiedAt = verifiedAt; }
    public String getRejectionReason() { return rejectionReason; }
    public void setRejectionReason(String rejectionReason) { this.rejectionReason = rejectionReason; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
