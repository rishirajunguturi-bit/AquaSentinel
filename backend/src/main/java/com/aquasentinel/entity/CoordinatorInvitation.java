package com.aquasentinel.entity;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Single-use, expiring invitation issued exclusively by the Primary Coordinator to onboard a regional Sub-Coordinator.
 */
@Entity
@Table(
        name = "coordinator_invitations",
        indexes = {
                @Index(name = "idx_coord_invite_token_hash", columnList = "token_hash", unique = true),
                @Index(name = "idx_coord_invite_email", columnList = "email")
        }
)
public class CoordinatorInvitation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "token_hash", nullable = false, unique = true, length = 128)
    private String tokenHash;

    @Column(nullable = false, length = 255)
    private String email;

    @Column(name = "prefilled_name", length = 255)
    private String prefilledName;

    @Column(name = "assigned_state", length = 120)
    private String assignedState;

    @Column(name = "assigned_district", length = 120)
    private String assignedDistrict;

    @Column(name = "invited_by_id", nullable = false)
    private Long invitedById;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "used_at")
    private Instant usedAt;

    @Column(name = "used_by_user_id")
    private Long usedByUserId;

    @Column(nullable = false)
    private boolean revoked = false;

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
    }

    public Long getId() { return id; }
    public String getTokenHash() { return tokenHash; }
    public void setTokenHash(String tokenHash) { this.tokenHash = tokenHash; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPrefilledName() { return prefilledName; }
    public void setPrefilledName(String prefilledName) { this.prefilledName = prefilledName; }
    public String getAssignedState() { return assignedState; }
    public void setAssignedState(String assignedState) { this.assignedState = assignedState; }
    public String getAssignedDistrict() { return assignedDistrict; }
    public void setAssignedDistrict(String assignedDistrict) { this.assignedDistrict = assignedDistrict; }
    public Long getInvitedById() { return invitedById; }
    public void setInvitedById(Long invitedById) { this.invitedById = invitedById; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Instant expiresAt) { this.expiresAt = expiresAt; }
    public Instant getUsedAt() { return usedAt; }
    public void setUsedAt(Instant usedAt) { this.usedAt = usedAt; }
    public Long getUsedByUserId() { return usedByUserId; }
    public void setUsedByUserId(Long usedByUserId) { this.usedByUserId = usedByUserId; }
    public boolean isRevoked() { return revoked; }
    public void setRevoked(boolean revoked) { this.revoked = revoked; }
}
