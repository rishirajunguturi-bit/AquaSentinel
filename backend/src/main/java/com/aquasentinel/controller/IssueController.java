package com.aquasentinel.controller;

import com.aquasentinel.dto.CreateIssueRequest;
import com.aquasentinel.dto.FeedbackRequest;
import com.aquasentinel.dto.IssueResponse;
import com.aquasentinel.dto.ReopenRequest;
import com.aquasentinel.entity.IssueStatus;
import com.aquasentinel.service.IssueService;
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

@RestController
@RequestMapping("/api/issues")
public class IssueController {

    private final IssueService issueService;

    public IssueController(IssueService issueService) {
        this.issueService = issueService;
    }

    @PostMapping
    @PreAuthorize("hasRole('REPORTER')")
    public ResponseEntity<IssueResponse> createIssue(
            @Valid @RequestBody CreateIssueRequest request,
            Authentication authentication) {
        IssueResponse created = issueService.createIssue(request, authentication.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping(value = "/{id}/media", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('REPORTER')")
    public ResponseEntity<IssueResponse.MediaItem> uploadMedia(
            @PathVariable Long id,
            @RequestParam("file") MultipartFile file,
            Authentication authentication) {
        IssueResponse.MediaItem media = issueService.addMedia(id, file, authentication.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(media);
    }

    @GetMapping("/mine")
    @PreAuthorize("hasRole('REPORTER')")
    public ResponseEntity<Page<IssueResponse>> getMyIssues(
            @RequestParam(required = false) IssueStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            Authentication authentication) {
        PageRequest pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        return ResponseEntity.ok(issueService.getMyIssues(authentication.getName(), status, pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('REPORTER', 'COORDINATOR', 'TECHNICIAN')")
    public ResponseEntity<IssueResponse> getIssueDetail(
            @PathVariable Long id,
            Authentication authentication) {
        return ResponseEntity.ok(issueService.getIssueDetail(id, authentication.getName()));
    }

    @GetMapping("/{id}/media/{filename}")
    @PreAuthorize("hasAnyRole('REPORTER', 'COORDINATOR', 'TECHNICIAN')")
    public ResponseEntity<byte[]> getMedia(
            @PathVariable Long id,
            @PathVariable String filename,
            Authentication authentication) {
        byte[] bytes = issueService.getOwnedMediaBytes(id, filename, authentication.getName());
        MediaType type = filename.endsWith(".png") ? MediaType.IMAGE_PNG : MediaType.IMAGE_JPEG;
        return ResponseEntity.ok().contentType(type).body(bytes);
    }

    @PostMapping("/{id}/feedback")
    @PreAuthorize("hasRole('REPORTER')")
    public ResponseEntity<IssueResponse.FeedbackItem> submitFeedback(
            @PathVariable Long id,
            @Valid @RequestBody FeedbackRequest request,
            Authentication authentication) {
        IssueResponse.FeedbackItem saved = issueService.submitFeedback(id, request, authentication.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PostMapping("/{id}/reopen")
    @PreAuthorize("hasRole('REPORTER')")
    public ResponseEntity<IssueResponse> reopenIssue(
            @PathVariable Long id,
            @Valid @RequestBody ReopenRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(issueService.reopenIssue(id, request, authentication.getName()));
    }
}
