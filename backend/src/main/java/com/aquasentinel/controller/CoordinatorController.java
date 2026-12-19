package com.aquasentinel.controller;

import com.aquasentinel.dto.*;
import com.aquasentinel.entity.IssueCategory;
import com.aquasentinel.entity.IssueStatus;
import com.aquasentinel.entity.Priority;
import com.aquasentinel.service.CoordinatorService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
public class CoordinatorController {

    private final CoordinatorService coordinatorService;

    public CoordinatorController(CoordinatorService coordinatorService) {
        this.coordinatorService = coordinatorService;
    }

    @GetMapping("/api/issues")
    @PreAuthorize("hasRole('COORDINATOR')")
    public ResponseEntity<Page<IssueResponse>> listIssues(
            @RequestParam(required = false) IssueStatus status,
            @RequestParam(required = false) IssueCategory category,
            @RequestParam(required = false) Priority priority,
            @RequestParam(required = false) String area,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            Authentication authentication) {
        PageRequest pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        String email = authentication != null ? authentication.getName() : null;
        return ResponseEntity.ok(coordinatorService.listIssues(status, category, priority, area, q, pageable, email));
    }

    @GetMapping("/api/issues/{id}/duplicate-candidates")
    @PreAuthorize("hasRole('COORDINATOR')")
    public ResponseEntity<List<DuplicateCandidateResponse>> getDuplicateCandidates(
            @PathVariable Long id,
            Authentication authentication) {
        String email = authentication != null ? authentication.getName() : null;
        return ResponseEntity.ok(coordinatorService.getDuplicateCandidates(id, email));
    }

    @PostMapping("/api/issues/{id}/ml-moderation")
    @PreAuthorize("hasRole('COORDINATOR')")
    public ResponseEntity<IssueResponse> moderateMlReport(
            @PathVariable Long id,
            @Valid @RequestBody MlModerationRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(coordinatorService.moderateMlReport(id, request, authentication.getName()));
    }

    @PatchMapping("/api/issues/{id}/triage")
    @PreAuthorize("hasRole('COORDINATOR')")
    public ResponseEntity<IssueResponse> triageIssue(
            @PathVariable Long id,
            @RequestBody TriageRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(coordinatorService.triageIssue(id, request, authentication.getName()));
    }

    @PostMapping("/api/issues/{id}/assignments")
    @PreAuthorize("hasRole('COORDINATOR')")
    public ResponseEntity<WorkOrderResponse> assignIssue(
            @PathVariable Long id,
            @Valid @RequestBody AssignRequest request,
            Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(coordinatorService.assignIssue(id, request, authentication.getName()));
    }

    @PatchMapping("/api/issues/{id}/override-priority")
    @PreAuthorize("hasRole('COORDINATOR')")
    public ResponseEntity<IssueResponse> overridePriority(
            @PathVariable Long id,
            @RequestBody TriageRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(coordinatorService.overridePriority(id, request, authentication.getName()));
    }

    @PostMapping("/api/issues/{id}/reassign")
    @PreAuthorize("hasRole('COORDINATOR')")
    public ResponseEntity<WorkOrderResponse> reassignTechnician(
            @PathVariable Long id,
            @Valid @RequestBody AssignRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(coordinatorService.reassignTechnician(id, request, authentication.getName()));
    }

    @GetMapping("/api/coordinator/verifications")
    @PreAuthorize("hasRole('COORDINATOR')")
    public ResponseEntity<List<PendingVerificationResponse>> listVerifications(
            @RequestParam(required = false) String status,
            Authentication authentication) {
        return ResponseEntity.ok(coordinatorService.listVerifications(status, authentication.getName()));
    }

    @PostMapping("/api/issues/{id}/verification/approve")
    @PreAuthorize("hasRole('COORDINATOR')")
    public ResponseEntity<IssueResponse> approveVerification(
            @PathVariable Long id,
            Authentication authentication) {
        return ResponseEntity.ok(coordinatorService.approveVerification(id, authentication.getName()));
    }

    @PostMapping("/api/issues/{id}/verification/reject")
    @PreAuthorize("hasRole('COORDINATOR')")
    public ResponseEntity<IssueResponse> rejectVerification(
            @PathVariable Long id,
            @Valid @RequestBody VerificationRejectRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(coordinatorService.rejectVerification(id, request, authentication.getName()));
    }

    @GetMapping("/api/coordinator/automation-status")
    @PreAuthorize("hasRole('COORDINATOR')")
    public ResponseEntity<java.util.Map<String, Object>> automationStatus(Authentication authentication) {
        return ResponseEntity.ok(coordinatorService.getAutomationOverview(authentication.getName()));
    }

    @GetMapping("/api/users/technicians")
    @PreAuthorize("hasRole('COORDINATOR')")
    public ResponseEntity<List<TechnicianSummary>> listTechnicians(Authentication authentication) {
        String email = authentication != null ? authentication.getName() : null;
        return ResponseEntity.ok(coordinatorService.listTechnicians(email));
    }

    @PostMapping("/api/issues/{id}/updates")
    @PreAuthorize("hasRole('COORDINATOR')")
    public ResponseEntity<Void> sendReporterUpdate(
            @PathVariable Long id,
            @Valid @RequestBody CoordinatorUpdateRequest request,
            Authentication authentication) {
        coordinatorService.sendReporterUpdate(id, request.getMessage(), authentication.getName());
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }
}
