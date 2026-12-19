package com.aquasentinel.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.Instant;

@Entity
@Table(
    name = "work_order",
    indexes = {
        @Index(name = "idx_work_order_technician_id", columnList = "technician_id")
    }
)
public class WorkOrder {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "issue_id", nullable = false)
    private WaterIssue issue;

    @Column(name = "technician_id", nullable = false)
    private Long technicianId;

    @Column(name = "assigned_by", nullable = false)
    private Long assignedBy;

    @Column(name = "due_at")
    private Instant dueAt;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 40)
    private IssueStatus status;

    @Column(name = "due_soon_alert_sent", nullable = false)
    private boolean dueSoonAlertSent = false;

    @Column(name = "last_urgent_alert_at")
    private Instant lastUrgentAlertAt;

    @Column(name = "overdue_escalated", nullable = false)
    private boolean overdueEscalated = false;

    @Column(name = "overdue_explanation", columnDefinition = "TEXT")
    private String overdueExplanation;

    @Column(name = "explanation_submitted_at")
    private Instant explanationSubmittedAt;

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
    public WaterIssue getIssue() { return issue; }
    public void setIssue(WaterIssue issue) { this.issue = issue; }
    public Long getTechnicianId() { return technicianId; }
    public void setTechnicianId(Long technicianId) { this.technicianId = technicianId; }
    public Long getAssignedBy() { return assignedBy; }
    public void setAssignedBy(Long assignedBy) { this.assignedBy = assignedBy; }
    public Instant getDueAt() { return dueAt; }
    public void setDueAt(Instant dueAt) { this.dueAt = dueAt; }
    public IssueStatus getStatus() { return status; }
    public void setStatus(IssueStatus status) { this.status = status; }
    public boolean isDueSoonAlertSent() { return dueSoonAlertSent; }
    public void setDueSoonAlertSent(boolean dueSoonAlertSent) { this.dueSoonAlertSent = dueSoonAlertSent; }
    public Instant getLastUrgentAlertAt() { return lastUrgentAlertAt; }
    public void setLastUrgentAlertAt(Instant lastUrgentAlertAt) { this.lastUrgentAlertAt = lastUrgentAlertAt; }
    public boolean isOverdueEscalated() { return overdueEscalated; }
    public void setOverdueEscalated(boolean overdueEscalated) { this.overdueEscalated = overdueEscalated; }
    public String getOverdueExplanation() { return overdueExplanation; }
    public void setOverdueExplanation(String overdueExplanation) { this.overdueExplanation = overdueExplanation; }
    public Instant getExplanationSubmittedAt() { return explanationSubmittedAt; }
    public void setExplanationSubmittedAt(Instant explanationSubmittedAt) { this.explanationSubmittedAt = explanationSubmittedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
