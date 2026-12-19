package com.aquasentinel.service;

import com.aquasentinel.dto.*;
import com.aquasentinel.entity.*;
import com.aquasentinel.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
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
    private LeakMlAnalyzer leakMlAnalyzer;
    private CoordinatorService coordinatorService;
    private AutomatedWorkflowService automatedWorkflowService;
    private RepairVerificationSubmissionRepository verificationRepository;

    @Autowired(required = false)
    public void setVerificationRepository(RepairVerificationSubmissionRepository verificationRepository) {
        this.verificationRepository = verificationRepository;
    }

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

    public IssueService(
            WaterIssueRepository issueRepository,
            IssueMediaRepository mediaRepository,
            IssueEventRepository eventRepository,
            FeedbackRepository feedbackRepository,
            WorkOrderRepository workOrderRepository,
            ResolutionRepository resolutionRepository,
            UserRepository userRepository,
            FileStorageService fileStorageService,
            NotificationService notificationService,
            LeakMlAnalyzer leakMlAnalyzer,
            CoordinatorService coordinatorService) {
        this(issueRepository, mediaRepository, eventRepository, feedbackRepository,
                workOrderRepository, resolutionRepository, userRepository, fileStorageService, notificationService);
        this.leakMlAnalyzer = leakMlAnalyzer;
        this.coordinatorService = coordinatorService;
    }

    @Autowired
    public IssueService(
            WaterIssueRepository issueRepository,
            IssueMediaRepository mediaRepository,
            IssueEventRepository eventRepository,
            FeedbackRepository feedbackRepository,
            WorkOrderRepository workOrderRepository,
            ResolutionRepository resolutionRepository,
            UserRepository userRepository,
            FileStorageService fileStorageService,
            NotificationService notificationService,
            @Autowired(required = false) LeakMlAnalyzer leakMlAnalyzer,
            @Autowired(required = false) CoordinatorService coordinatorService,
            @Autowired(required = false) AutomatedWorkflowService automatedWorkflowService) {
        this(issueRepository, mediaRepository, eventRepository, feedbackRepository,
                workOrderRepository, resolutionRepository, userRepository, fileStorageService,
                notificationService, leakMlAnalyzer, coordinatorService);
        this.automatedWorkflowService = automatedWorkflowService;
    }

    public Long getUserIdByEmail(String email) {
        return getActiveUserByEmail(email).getId();
    }

    private User getActiveUserByEmail(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        if (user.getAccountStatus() != AccountStatus.ACTIVE) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Your account is " + user.getAccountStatus().name().toLowerCase() + " and cannot perform this action");
        }
        return user;
    }

    @Transactional
    public IssueResponse createIssue(CreateIssueRequest req, String reporterEmail) {
        User reporter = getActiveUserByEmail(reporterEmail);
        ProfileCompletionHelper.assertComplete(reporter);
        Long reporterId = reporter.getId();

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

        return toResponse(saved, List.of(), List.of(event), null, null, null, List.of());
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

        if (leakMlAnalyzer != null) {
            try {
                byte[] imageBytes = file.getBytes();
                MlAnalysisResult ml = leakMlAnalyzer.analyzeImage(imageBytes);
                issue.setMlVerificationStatus(ml.verificationStatus());
                issue.setMlLeakProbability(ml.positiveProbability());
                issue.setMlManualReviewRequired(ml.manualReviewRequired());
                issue.setMlModerationStatus(ml.manualReviewRequired() ? "PENDING_VERIFICATION" : "NONE");
                issue.setMlModelVersion(ml.modelVersion());
                issue.setMlEmbedding(ml.embeddingVector());
                issueRepository.save(issue);

                long confidencePct = Math.round(ml.positiveProbability() * 100);
                String mlNote = ml.manualReviewRequired()
                        ? String.format("ML leakage check: %s (%d%% confidence) — sent for manual review",
                                ml.verificationStatus(), confidencePct)
                        : String.format("ML leakage check: %s (%d%% confidence)",
                                ml.verificationStatus(), confidencePct);

                IssueEvent mlEvent = new IssueEvent();
                mlEvent.setIssue(issue);
                mlEvent.setActorId(reporterId);
                mlEvent.setOldStatus(issue.getStatus());
                mlEvent.setNewStatus(issue.getStatus());
                mlEvent.setNote(mlNote);
                eventRepository.save(mlEvent);

                if (automatedWorkflowService != null) {
                    automatedWorkflowService.processSubmissionAfterMl(issue, ml, reporterId);
                } else {
                    if (ml.manualReviewRequired()) {
                        notifyMatchingCoordinators(
                                issue,
                                "Issue #" + issue.getId() + " photo flagged as " + ml.verificationStatus()
                                        + " (" + confidencePct + "%) — coordinator verification required before any strike.",
                                "ML_REVIEW",
                                "NEGATIVE".equals(ml.verificationStatus()) ? NotificationPriority.URGENT : NotificationPriority.HIGH
                        );
                    }
                    if (coordinatorService != null) {
                        List<DuplicateCandidateResponse> dupes = coordinatorService.getDuplicateCandidates(issue.getId());
                        if (!dupes.isEmpty()) {
                            DuplicateCandidateResponse top = dupes.get(0);
                            notifyMatchingCoordinators(
                                    issue,
                                    String.format("Possible duplicate detected: Issue #%d matches #%d (%s).",
                                            issue.getId(), top.id(), top.matchReason()),
                                    "DUPLICATE_ALERT",
                                    NotificationPriority.HIGH
                            );
                        }
                    }
                }
            } catch (Exception ignored) {
                // Storage already succeeded; ML error must not block issue evidence upload
            }
        }

        if (leakMlAnalyzer == null && coordinatorService != null) {
            try {
                List<DuplicateCandidateResponse> dupes = coordinatorService.getDuplicateCandidates(issue.getId());
                if (!dupes.isEmpty()) {
                    DuplicateCandidateResponse top = dupes.get(0);
                    notifyMatchingCoordinators(
                            issue,
                            String.format("Possible duplicate detected: Issue #%d matches #%d (%s).",
                                    issue.getId(), top.id(), top.matchReason()),
                            "DUPLICATE_ALERT",
                            NotificationPriority.HIGH
                    );
                }
            } catch (Exception ignored) {
            }
        }

        return new IssueResponse.MediaItem(saved.getId(), saved.getFileUrl(), saved.getMediaType(), saved.getUploadedAt());
    }

    private void notifyMatchingCoordinators(WaterIssue issue, String message, String type, NotificationPriority priority) {
        List<User> coordinators = userRepository.findByRole(Role.COORDINATOR);
        for (User coordinator : coordinators) {
            if (RegionScopeHelper.matchesIssueRegion(coordinator, issue)) {
                notificationService.notifyUser(coordinator.getId(), message, type, priority);
            }
        }
    }

    public Page<IssueResponse> getMyIssues(String reporterEmail, IssueStatus status, Pageable pageable) {
        Long reporterId = getUserIdByEmail(reporterEmail);
        Page<WaterIssue> page = (status != null)
                ? issueRepository.findByReporterIdAndStatus(reporterId, status, pageable)
                : issueRepository.findByReporterId(reporterId, pageable);

        return page.map(issue -> toResponse(issue, List.of(), List.of(), null, null, null, List.of()));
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
                                r.getId(),
                                r.getRepairNotes(),
                                r.getResolvedAt(),
                                r.getBeforeEvidenceUrl(),
                                r.getEvidenceUrl(),
                                r.getVerificationStatus(),
                                r.getVerifiedByCoordinatorId(),
                                r.getVerifiedByCoordinatorId() != null
                                        ? userRepository.findById(r.getVerifiedByCoordinatorId())
                                                .map(User::getName)
                                                .orElse("Coordinator #" + r.getVerifiedByCoordinatorId())
                                        : null,
                                r.getVerifiedAt(),
                                r.getRejectionReason(),
                                r.getSubmissionCount()))
                        .orElse(null)
                : null;

        List<IssueResponse.VerificationHistoryItem> verificationHistory = verificationRepository != null
                ? verificationRepository.findByIssueIdOrderBySubmissionNumberAsc(issueId).stream()
                        .map(v -> new IssueResponse.VerificationHistoryItem(
                                v.getId(),
                                v.getSubmissionNumber(),
                                v.getTechnicianId(),
                                userRepository.findById(v.getTechnicianId())
                                        .map(User::getName)
                                        .orElse("Technician #" + v.getTechnicianId()),
                                v.getBeforePhotoUrl(),
                                v.getAfterPhotoUrl(),
                                v.getRepairNotes(),
                                v.getSubmittedAt(),
                                v.getVerificationStatus(),
                                v.getCoordinatorId(),
                                v.getCoordinatorId() != null
                                        ? userRepository.findById(v.getCoordinatorId())
                                                .map(User::getName)
                                                .orElse("Coordinator #" + v.getCoordinatorId())
                                        : null,
                                v.getVerifiedAt(),
                                v.getRejectionReason()))
                        .toList()
                : List.of();

        return toResponse(issue, media, events, feedback, assignment, resolution, verificationHistory);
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
            RegionScopeHelper.assertCanManageIssue(caller, issue);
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
            IssueResponse.ResolutionItem resolution,
            List<IssueResponse.VerificationHistoryItem> verificationHistory) {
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

        User reporter = userRepository.findById(issue.getReporterId()).orElse(null);
        String reporterName = reporter != null ? reporter.getName() : "Unknown";
        int reporterViolations = reporter != null ? reporter.getViolationCount() : 0;
        String reporterStatus = reporter != null ? reporter.getAccountStatus().name() : AccountStatus.ACTIVE.name();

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
                resolution,
                verificationHistory != null ? verificationHistory : List.of(),
                issue.getMlVerificationStatus(),
                issue.getMlLeakProbability(),
                issue.isMlManualReviewRequired(),
                TriageSuggestionHelper.modelVersion(issue, leakMlAnalyzer),
                TriageSuggestionHelper.supportsSeverity(leakMlAnalyzer),
                TriageSuggestionHelper.severityNote(leakMlAnalyzer),
                TriageSuggestionHelper.suggestPriority(issue, leakMlAnalyzer),
                issue.getMlModerationStatus(),
                issue.getMlModerationNote(),
                reporterViolations,
                reporterStatus,
                issue.isAiAutoAssigned(),
                issue.isAiEscalated(),
                issue.getAiWorkflowSummary()
        );
    }
}
