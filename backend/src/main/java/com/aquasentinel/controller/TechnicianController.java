package com.aquasentinel.controller;

import com.aquasentinel.dto.ResolutionResponse;
import com.aquasentinel.dto.UpdateWorkOrderStatusRequest;
import com.aquasentinel.dto.WorkOrderDetailResponse;
import com.aquasentinel.service.TechnicianService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;

@RestController
@RequestMapping("/api/work-orders")
public class TechnicianController {

    private final TechnicianService technicianService;

    public TechnicianController(TechnicianService technicianService) {
        this.technicianService = technicianService;
    }

    @GetMapping("/mine")
    @PreAuthorize("hasRole('TECHNICIAN')")
    public ResponseEntity<Page<WorkOrderDetailResponse>> getMyWorkOrders(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            Authentication authentication) {
        PageRequest pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        return ResponseEntity.ok(technicianService.getMyWorkOrders(authentication.getName(), pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('TECHNICIAN')")
    public ResponseEntity<WorkOrderDetailResponse> getWorkOrder(
            @PathVariable Long id,
            Authentication authentication) {
        return ResponseEntity.ok(technicianService.getWorkOrderDetail(id, authentication.getName()));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('TECHNICIAN')")
    public ResponseEntity<WorkOrderDetailResponse> updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody UpdateWorkOrderStatusRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(technicianService.updateStatus(id, request, authentication.getName()));
    }

    @PostMapping(value = "/{id}/resolution", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('TECHNICIAN')")
    public ResponseEntity<ResolutionResponse> submitResolution(
            @PathVariable Long id,
            @RequestParam(required = false) String repairNotes,
            @RequestParam(required = false) Instant resolvedAt,
            @RequestParam(value = "file", required = false) MultipartFile file,
            Authentication authentication) {
        ResolutionResponse created = technicianService.submitResolution(
                id, repairNotes, resolvedAt, file, authentication.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/{id}/evidence/{filename}")
    public ResponseEntity<byte[]> getEvidence(
            @PathVariable Long id,
            @PathVariable String filename,
            Authentication authentication) {
        byte[] bytes = technicianService.getEvidenceBytes(id, filename, authentication.getName());
        MediaType type = filename.endsWith(".png") ? MediaType.IMAGE_PNG : MediaType.IMAGE_JPEG;
        return ResponseEntity.ok().contentType(type).body(bytes);
    }
}
