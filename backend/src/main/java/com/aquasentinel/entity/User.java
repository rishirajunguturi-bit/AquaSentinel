package com.aquasentinel.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role;

    @Column(length = 30)
    private String phone;

    @Column(name = "base_address", length = 500)
    private String baseAddress;

    @Column(name = "base_lat", precision = 9, scale = 6)
    private BigDecimal baseLat;

    @Column(name = "base_lng", precision = 9, scale = 6)
    private BigDecimal baseLng;

    @Column(name = "assignment_blocked", nullable = false)
    private boolean assignmentBlocked = false;

    @Column(name = "avatar_url", length = 500)
    private String avatarUrl;

    @Column(name = "primary_coordinator")
    private Boolean primaryCoordinator = false;

    @Column(name = "assigned_state", length = 120)
    private String assignedState;

    @Column(name = "assigned_district", length = 120)
    private String assignedDistrict;

    @Enumerated(EnumType.STRING)
    @Column(name = "account_status", length = 20)
    private AccountStatus accountStatus = AccountStatus.ACTIVE;

    @Column(name = "status_reason", length = 500)
    private String statusReason;

    @Column(name = "violation_count")
    private Integer violationCount = 0;

    @Column(name = "banned_at")
    private Instant bannedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
        if (this.primaryCoordinator == null) this.primaryCoordinator = false;
        if (this.accountStatus == null) this.accountStatus = AccountStatus.ACTIVE;
        if (this.violationCount == null) this.violationCount = 0;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public Role getRole() {
        return role;
    }

    public void setRole(Role role) {
        this.role = role;
    }

    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getBaseAddress() { return baseAddress; }
    public void setBaseAddress(String baseAddress) { this.baseAddress = baseAddress; }
    public BigDecimal getBaseLat() { return baseLat; }
    public void setBaseLat(BigDecimal baseLat) { this.baseLat = baseLat; }
    public BigDecimal getBaseLng() { return baseLng; }
    public void setBaseLng(BigDecimal baseLng) { this.baseLng = baseLng; }
    public boolean isAssignmentBlocked() { return assignmentBlocked; }
    public void setAssignmentBlocked(boolean assignmentBlocked) { this.assignmentBlocked = assignmentBlocked; }
    public String getAvatarUrl() { return avatarUrl; }
    public void setAvatarUrl(String avatarUrl) { this.avatarUrl = avatarUrl; }
    public boolean isPrimaryCoordinator() { return Boolean.TRUE.equals(primaryCoordinator); }
    public void setPrimaryCoordinator(Boolean primaryCoordinator) { this.primaryCoordinator = Boolean.TRUE.equals(primaryCoordinator); }
    public String getAssignedState() { return assignedState; }
    public void setAssignedState(String assignedState) { this.assignedState = assignedState; }
    public String getAssignedDistrict() { return assignedDistrict; }
    public void setAssignedDistrict(String assignedDistrict) { this.assignedDistrict = assignedDistrict; }
    public AccountStatus getAccountStatus() { return accountStatus != null ? accountStatus : AccountStatus.ACTIVE; }
    public void setAccountStatus(AccountStatus accountStatus) { this.accountStatus = accountStatus != null ? accountStatus : AccountStatus.ACTIVE; }
    public String getStatusReason() { return statusReason; }
    public void setStatusReason(String statusReason) { this.statusReason = statusReason; }
    public int getViolationCount() { return violationCount != null ? violationCount : 0; }
    public void setViolationCount(Integer violationCount) { this.violationCount = violationCount != null ? violationCount : 0; }
    public Instant getBannedAt() { return bannedAt; }
    public void setBannedAt(Instant bannedAt) { this.bannedAt = bannedAt; }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
