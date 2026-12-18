package com.aquasentinel.controller;

import com.aquasentinel.dto.*;
import com.aquasentinel.entity.AccountStatus;
import com.aquasentinel.entity.Role;
import com.aquasentinel.service.AdminService;
import com.aquasentinel.service.CoordinatorInvitationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('PRIMARY_COORDINATOR')")
public class AdminController {

    private final AdminService adminService;
    private final CoordinatorInvitationService invitationService;

    public AdminController(AdminService adminService, CoordinatorInvitationService invitationService) {
        this.adminService = adminService;
        this.invitationService = invitationService;
    }

    @GetMapping("/users")
    public ResponseEntity<List<AdminUserResponse>> listUsers(
            @RequestParam(required = false) Role role,
            @RequestParam(required = false) AccountStatus status,
            @RequestParam(required = false) String q,
            Authentication authentication) {
        return ResponseEntity.ok(adminService.listUsers(role, status, q, authentication.getName()));
    }

    @GetMapping("/users/{id}/warnings")
    public ResponseEntity<List<UserWarningResponse>> getUserWarnings(
            @PathVariable Long id,
            Authentication authentication) {
        return ResponseEntity.ok(adminService.getUserWarnings(id, authentication.getName()));
    }

    @PatchMapping("/users/{id}/status")
    public ResponseEntity<AdminUserResponse> updateAccountStatus(
            @PathVariable Long id,
            @Valid @RequestBody ModerationStatusRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(adminService.updateAccountStatus(id, request, authentication.getName()));
    }

    @DeleteMapping("/users/{id}")
    public ResponseEntity<Void> deleteUser(
            @PathVariable Long id,
            Authentication authentication) {
        adminService.deleteUser(id, authentication.getName());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/sub-coordinators")
    public ResponseEntity<AdminUserResponse> createSubCoordinator(
            @Valid @RequestBody CreateSubCoordinatorRequest request,
            Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(adminService.createSubCoordinator(request, authentication.getName()));
    }

    @PatchMapping("/sub-coordinators/{id}/region")
    public ResponseEntity<AdminUserResponse> updateSubCoordinatorRegion(
            @PathVariable Long id,
            @RequestBody UpdateRegionRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(adminService.updateSubCoordinatorRegion(id, request, authentication.getName()));
    }

    @PostMapping("/sub-coordinators/invite")
    public ResponseEntity<CoordinatorInvitationResponse> createInvitation(
            @Valid @RequestBody InviteSubCoordinatorRequest request,
            Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(invitationService.createInvite(request, authentication.getName()));
    }

    @GetMapping("/sub-coordinators/invitations")
    public ResponseEntity<List<CoordinatorInvitationResponse>> listInvitations(Authentication authentication) {
        return ResponseEntity.ok(invitationService.listInvites(authentication.getName()));
    }

    @PostMapping("/sub-coordinators/invitations/{id}/revoke")
    public ResponseEntity<CoordinatorInvitationResponse> revokeInvitation(
            @PathVariable Long id,
            Authentication authentication) {
        return ResponseEntity.ok(invitationService.revokeInvite(id, authentication.getName()));
    }
}
