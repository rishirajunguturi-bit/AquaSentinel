package com.aquasentinel.service;

import com.aquasentinel.dto.CreateIssueRequest;
import com.aquasentinel.dto.FeedbackRequest;
import com.aquasentinel.dto.IssueResponse;
import com.aquasentinel.dto.ReopenRequest;
import com.aquasentinel.entity.*;
import com.aquasentinel.repository.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;

@Service
public class IssueService {

    private final WaterIssueRepository issueRepository;
    private final IssueMediaRepository mediaRepository;
    private final IssueEventRepository eventRepository;
    private final FeedbackRepository feedbackRepository;
    private final WorkOrderRepository workOrderRepository;
    private final ResolutionRepository resolutionRepository;
    private final UserRepository userRepository;
    private final FileStorageService fileStorageService;
    private final NotificationService notificationService;

    public IssueService(
            WaterIssueRepository issueRepository,
            IssueMediaRepository mediaRepository,
            IssueEventRepository eventRepository,
            FeedbackRepository feedbackRepository,
            WorkOrderRepository workOrderRepository,
            ResolutionRepository resolutionRepository,
            UserRepository userRepository,
            FileStorageService fileStorageService,
            NotificationService notificationService) {
        this.issueRepository = issueRepository;
        this.mediaRepository = mediaRepository;
        this.eventRepository = eventRepository;
        this.feedbackRepository = feedbackRepository;
        this.workOrderRepository = workOrderRepository;
        this.resolutionRepository = resolutionRepository;
        this.userRepository = userRepository;
        this.fileStorageService = fileStorageService;
        this.notificationService = notificationService;
    }

    public Long getUserIdByEmail(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"))
                .getId();
    }

    @Transactional
    public IssueResponse createIssue(CreateIssueRequest req, String reporterEmail) {
        Long reporterId = getUserIdByEmail(reporterEmail);

        WaterIssue issue = new WaterIssue();
        issue.setReporterId(reporterId);
        issue.setCategory(req.getCategory());
        issue.setDescription(req.getDescription().trim());
        issue.setLatitude(req.getLatitude());
        issue.setLongitude(req.getLongitude());
        issue.setAddress(req.getAddress().trim());
        issue.setLandmark(req.getLandmark() != null && !req.getLandmark().isBlank() ? req.getLandmark().trim() : null);
        issue.setObservedAt(req.getObservedAt());
        issue.setSeverity(req.getSeverity());
        issue.setStatus(IssueStatus.OPEN);
        issue.setReopenCount(0);

        WaterIssue saved = issueRepository.save(issue);

        IssueEvent event = new IssueEvent();
        event.setIssue(saved);
        event.setActorId(reporterId);
        event.setOldStatus(null);
        event.setNewStatus(IssueStatus.OPEN);
        event.setNote("Issue reported");
        eventRepository.save(event);

        notificationService.notifyUser(reporterId, "Issue #" + saved.getId() + " submitted (OPEN).");

        return toResponse(saved, List.of(), List.of(event), null, null, null);
    }

    @Transactional
    public IssueResponse.MediaItem addMedia(Long issueId, MultipartFile file, String reporterEmail) {
        Long reporterId = getUserIdByEmail(reporterEmail);
        WaterIssue issue = getOwnedIssue(issueId, reporterId);

        String filename = fileStorageService.storeImage(file);
        IssueMedia media = new IssueMedia();
        media.setIssue(issue);
        media.setFileUrl("/api/issues/" + issueId + "/media/" + filename);
        media.setMediaType(file.getContentType());
        media.setUploadedAt(Instant.now());

        IssueMedia saved = mediaRepository.save(media);
        return new IssueResponse.MediaItem(saved.getId(), saved.getFileUrl(), saved.getMediaType(), saved.getUploadedAt());
    }

    public Page<IssueResponse> getMyIssues(String reporterEmail, IssueStatus status, Pageable pageable) {
        Long reporterId = getUserIdByEmail(reporterEmail);
        Page<WaterIssue> page = (status != null)
                ? issueRepository.findByReporterIdAndStatus(reporterId, status, pageable)
                : issueRepository.findByReporterId(reporterId, pageable);

        return page.map(issue -> toResponse(issue, List.of(), List.of(), null, null, null));
    }

    public IssueResponse getIssueDetail(Long issueId, String callerEmail) {
        User caller = userRepository.findByEmail(callerEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));

        assertCanViewIssue(issue, caller);

        List<IssueMedia> media = mediaRepository.findByIssueIdOrderByUploadedAtAsc(issueId);
        List<IssueEvent> events = eventRepository.findByIssueIdOrderByCreatedAtAsc(issueId);
        Feedback feedback = feedbackRepository.findByIssueIdAndCycle(issueId, issue.getReopenCount()).orElse(null);
        WorkOrder latestWo = workOrderRepository.findFirstByIssueIdOrderByCreatedAtDesc(issueId).orElse(null);
        IssueResponse.AssignmentItem assignment = latestWo != null
                ? new IssueResponse.AssignmentItem(
                        latestWo.getId(),
                        latestWo.getTechnicianId(),
                        userRepository.findById(latestWo.getTechnicianId())
                                .map(User::getName)
                                .orElse("Technician #" + latestWo.getTechnicianId()),
                        latestWo.getDueAt(),
                        latestWo.getStatus().name())
                : null;
        IssueResponse.ResolutionItem resolution = latestWo != null
                ? resolutionRepository.findByWorkOrderId(latestWo.getId())
                        .map(r -> new IssueResponse.ResolutionItem(
                                r.getId(), r.getRepairNotes(), r.getResolvedAt(), r.getEvidenceUrl()))
                        .orElse(null)
                : null;

        return toResponse(issue, media, events, feedback, assignment, resolution);
    }

    public byte[] getOwnedMediaBytes(Long issueId, String filename, String callerEmail) {
        User caller = userRepository.findByEmail(callerEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));

        assertCanViewIssue(issue, caller);
        return fileStorageService.loadImage(filename);
    }

    private void assertCanViewIssue(WaterIssue issue, User caller) {
        if (caller.getRole() == Role.COORDINATOR) {
            return;
        }
        if (caller.getRole() == Role.REPORTER && issue.getReporterId().equals(caller.getId())) {
            return;
        }
        if (caller.getRole() == Role.TECHNICIAN
                && workOrderRepository.existsByIssueIdAndTechnicianId(issue.getId(), caller.getId())) {
            return;
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have permission to view this issue");
    }

    @Transactional
    public IssueResponse.FeedbackItem submitFeedback(Long issueId, FeedbackRequest req, String reporterEmail) {
        Long reporterId = getUserIdByEmail(reporterEmail);
        WaterIssue issue = getOwnedIssue(issueId, reporterId);

        if (issue.getStatus() != IssueStatus.RESOLVED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Feedback allowed only when issue is RESOLVED");
        }
        int cycle = issue.getReopenCount();
        if (feedbackRepository.existsByIssueIdAndCycle(issueId, cycle)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Feedback already submitted for this resolution cycle");
        }

        Feedback feedback = new Feedback();
        feedback.setIssue(issue);
        feedback.setReporterId(reporterId);
        feedback.setCycle(cycle);
        feedback.setRating(req.getRating());
        feedback.setComment(req.getComment());

        Feedback saved = feedbackRepository.save(feedback);
        return new IssueResponse.FeedbackItem(
                saved.getId(), saved.getCycle(), saved.getRating(), saved.getComment(), saved.getCreatedAt()
        );
    }

    @Transactional
    public IssueResponse reopenIssue(Long issueId, ReopenRequest req, String reporterEmail) {
        Long reporterId = getUserIdByEmail(reporterEmail);
        WaterIssue issue = getOwnedIssue(issueId, reporterId);

        if (issue.getStatus() != IssueStatus.RESOLVED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only RESOLVED issues can be reopened");
        }

        IssueStatus oldStatus = issue.getStatus();
        issue.setStatus(IssueStatus.REOPENED);
        issue.setReopenCount(issue.getReopenCount() + 1);
        WaterIssue saved = issueRepository.save(issue);

        IssueEvent event = new IssueEvent();
        event.setIssue(saved);
        event.setActorId(reporterId);
        event.setOldStatus(oldStatus);
        event.setNewStatus(IssueStatus.REOPENED);
        event.setNote(req.getReason().trim());
        eventRepository.save(event);

        notificationService.notifyUser(reporterId, "Issue #" + saved.getId() + " was reopened.");

        return getIssueDetail(issueId, reporterEmail);
    }

    private WaterIssue getOwnedIssue(Long issueId, Long reporterId) {
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));
        if (!issue.getReporterId().equals(reporterId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this issue");
        }
        return issue;
    }

    private IssueResponse toResponse(
            WaterIssue issue,
            List<IssueMedia> media,
            List<IssueEvent> events,
            Feedback feedback,
            IssueResponse.AssignmentItem activeAssignment,
            IssueResponse.ResolutionItem resolution) {
        List<IssueResponse.MediaItem> mediaItems = media.stream()
                .map(m -> new IssueResponse.MediaItem(m.getId(), m.getFileUrl(), m.getMediaType(), m.getUploadedAt()))
                .toList();

        List<IssueResponse.EventItem> eventItems = events.stream()
                .map(e -> new IssueResponse.EventItem(
                        e.getId(),
                        e.getOldStatus() != null ? e.getOldStatus().name() : null,
                        e.getNewStatus().name(),
                        e.getNote(),
                        e.getCreatedAt()))
                .toList();

        IssueResponse.FeedbackItem feedbackItem = feedback != null
                ? new IssueResponse.FeedbackItem(
                        feedback.getId(), feedback.getCycle(), feedback.getRating(), feedback.getComment(), feedback.getCreatedAt())
                : null;

        String reporterName = userRepository.findById(issue.getReporterId())
                .map(User::getName)
                .orElse("Unknown");

        return new IssueResponse(
                issue.getId(),
                issue.getReporterId(),
                reporterName,
                issue.getCategory().name(),
                issue.getDescription(),
                issue.getLatitude(),
                issue.getLongitude(),
                issue.getAddress(),
                issue.getLandmark(),
                issue.getSeverity() != null ? issue.getSeverity().name() : null,
                issue.getPriority() != null ? issue.getPriority().name() : null,
                issue.getStatus().name(),
                issue.getObservedAt(),
                issue.getReopenCount(),
                issue.getCreatedAt(),
                issue.getUpdatedAt(),
                mediaItems,
                eventItems,
                feedbackItem,
                activeAssignment,
                resolution
        );
    }
}
