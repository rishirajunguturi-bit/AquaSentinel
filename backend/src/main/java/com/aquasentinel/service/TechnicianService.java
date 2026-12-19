package com.aquasentinel.service;

import com.aquasentinel.dto.IssueResponse;
import com.aquasentinel.dto.ResolutionResponse;
import com.aquasentinel.dto.UpdateWorkOrderStatusRequest;
import com.aquasentinel.dto.WorkOrderDetailResponse;
import com.aquasentinel.entity.*;
import com.aquasentinel.exception.UnprocessableEntityException;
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
import java.util.Map;
import java.util.Objects;

@Service
public class TechnicianService {

    private static final Map<IssueStatus, IssueStatus> ALLOWED_NEXT = Map.of(
            IssueStatus.ASSIGNED, IssueStatus.ACCEPTED,
            IssueStatus.ACCEPTED, IssueStatus.INSPECTING,
            IssueStatus.INSPECTING, IssueStatus.IN_PROGRESS,
            IssueStatus.REWORK_REQUIRED, IssueStatus.IN_PROGRESS
    );

    private final WorkOrderRepository workOrderRepository;
    private final WaterIssueRepository issueRepository;
    private final IssueMediaRepository mediaRepository;
    private final IssueEventRepository eventRepository;
    private final ResolutionRepository resolutionRepository;
    private final UserRepository userRepository;
    private final FileStorageService fileStorageService;
    private final NotificationService notificationService;
    private RepairVerificationSubmissionRepository verificationRepository;

    public TechnicianService(
            WorkOrderRepository workOrderRepository,
            WaterIssueRepository issueRepository,
            IssueMediaRepository mediaRepository,
            IssueEventRepository eventRepository,
            ResolutionRepository resolutionRepository,
            UserRepository userRepository,
            FileStorageService fileStorageService,
            NotificationService notificationService) {
        this.workOrderRepository = workOrderRepository;
        this.issueRepository = issueRepository;
        this.mediaRepository = mediaRepository;
        this.eventRepository = eventRepository;
        this.resolutionRepository = resolutionRepository;
        this.userRepository = userRepository;
        this.fileStorageService = fileStorageService;
        this.notificationService = notificationService;
    }

    @Autowired
    public TechnicianService(
            WorkOrderRepository workOrderRepository,
            WaterIssueRepository issueRepository,
            IssueMediaRepository mediaRepository,
            IssueEventRepository eventRepository,
            ResolutionRepository resolutionRepository,
            UserRepository userRepository,
            FileStorageService fileStorageService,
            NotificationService notificationService,
            @Autowired(required = false) RepairVerificationSubmissionRepository verificationRepository) {
        this(workOrderRepository, issueRepository, mediaRepository, eventRepository,
                resolutionRepository, userRepository, fileStorageService, notificationService);
        this.verificationRepository = verificationRepository;
    }

    @Transactional(readOnly = true)
    public Page<WorkOrderDetailResponse> getMyWorkOrders(String techEmail, IssueStatus status, Pageable pageable) {
        User tech = getUserByEmail(techEmail);
        Page<WorkOrder> page = (status != null)
                ? workOrderRepository.findByTechnicianIdAndStatus(tech.getId(), status, pageable)
                : workOrderRepository.findByTechnicianId(tech.getId(), pageable);
        return page.map(this::toDetailResponse);
    }

    @Transactional(readOnly = true)
    public WorkOrderDetailResponse getWorkOrderDetail(Long workOrderId, String techEmail) {
        User tech = getUserByEmail(techEmail);
        WorkOrder wo = getAssignedWorkOrder(workOrderId, tech.getId());
        return toDetailResponse(wo);
    }

    @Transactional
    public WorkOrderDetailResponse updateStatus(
            Long workOrderId,
            UpdateWorkOrderStatusRequest req,
            String techEmail) {
        User tech = getUserByEmail(techEmail);
        ProfileCompletionHelper.assertComplete(tech);
        WorkOrder wo = getAssignedWorkOrder(workOrderId, tech.getId());

        IssueStatus target = req.getStatus();
        if (target == IssueStatus.RESOLVED) {
            throw new UnprocessableEntityException(
                    "Technicians cannot mark issues as RESOLVED directly; submit repair evidence for coordinator verification");
        }
        if (target == IssueStatus.PENDING_VERIFICATION || target == IssueStatus.REWORK_REQUIRED) {
            throw new UnprocessableEntityException(
                    "Status " + target + " cannot be set directly via status update");
        }

        IssueStatus current = wo.getStatus();
        IssueStatus expectedNext = ALLOWED_NEXT.get(current);
        if (expectedNext == null || expectedNext != target) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Invalid status transition from " + current + " to " + target);
        }

        if (target == IssueStatus.IN_PROGRESS && current != IssueStatus.REWORK_REQUIRED) {
            boolean hasBeforePhoto = mediaRepository.findByIssueIdOrderByUploadedAtAsc(wo.getIssue().getId())
                    .stream()
                    .anyMatch(m -> "BEFORE_REPAIR".equals(m.getMediaType()));
            if (!hasBeforePhoto) {
                throw new UnprocessableEntityException("A BEFORE photo is required before starting repair (IN_PROGRESS)");
            }
        }

        wo.setStatus(target);
        WorkOrder savedWo = workOrderRepository.save(wo);

        WaterIssue issue = savedWo.getIssue();
        issue.setStatus(target);
        issueRepository.save(issue);

        IssueEvent event = new IssueEvent();
        event.setIssue(issue);
        event.setActorId(tech.getId());
        event.setOldStatus(current);
        event.setNewStatus(target);
        event.setNote(req.getNote() != null && !req.getNote().isBlank()
                ? req.getNote().trim()
                : "Work order status updated to " + target);
        eventRepository.save(event);

        notificationService.notifyUser(issue.getReporterId(),
                "Issue #" + issue.getId() + " status updated to " + target + ".");
        notificationService.notifyUser(wo.getAssignedBy(),
                "Work order #" + wo.getId() + " for Issue #" + issue.getId() + " updated to " + target + ".");

        return toDetailResponse(savedWo);
    }

    @Transactional
    public IssueResponse.MediaItem uploadBeforePhoto(Long workOrderId, MultipartFile file, String techEmail) {
        User tech = getUserByEmail(techEmail);
        WorkOrder wo = getAssignedWorkOrder(workOrderId, tech.getId());
        if (wo.getStatus() != IssueStatus.ACCEPTED
                && wo.getStatus() != IssueStatus.INSPECTING
                && wo.getStatus() != IssueStatus.IN_PROGRESS
                && wo.getStatus() != IssueStatus.REWORK_REQUIRED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Before photo can only be uploaded after accepting the job or during rework");
        }
        String filename = fileStorageService.storeImage(file);
        IssueMedia media = new IssueMedia();
        media.setIssue(wo.getIssue());
        media.setFileUrl("/api/work-orders/" + workOrderId + "/evidence/" + filename);
        media.setMediaType("BEFORE_REPAIR");
        media.setUploadedAt(Instant.now());
        IssueMedia saved = mediaRepository.save(media);
        return new IssueResponse.MediaItem(saved.getId(), saved.getFileUrl(), saved.getMediaType(), saved.getUploadedAt());
    }

    @Transactional
    public ResolutionResponse submitResolution(
            Long workOrderId,
            String repairNotes,
            Instant resolvedAt,
            MultipartFile file,
            String techEmail) {
        return submitResolution(workOrderId, repairNotes, resolvedAt, null, file, techEmail);
    }

    @Transactional
    public ResolutionResponse submitResolution(
            Long workOrderId,
            String repairNotes,
            Instant resolvedAt,
            MultipartFile beforeFile,
            MultipartFile afterFile,
            String techEmail) {
        User tech = getUserByEmail(techEmail);
        ProfileCompletionHelper.assertComplete(tech);
        WorkOrder wo = getAssignedWorkOrder(workOrderId, tech.getId());

        if (wo.getStatus() == IssueStatus.PENDING_VERIFICATION) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Repair evidence has already been submitted and is pending coordinator verification");
        }
        if (wo.getStatus() != IssueStatus.IN_PROGRESS) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Verification submission allowed only when work order is IN_PROGRESS");
        }

        if (repairNotes == null || repairNotes.isBlank()) {
            throw new UnprocessableEntityException("Repair notes are required");
        }
        Instant submittedTimestamp = resolvedAt != null ? resolvedAt : Instant.now();
        if (afterFile == null || afterFile.isEmpty()) {
            throw new UnprocessableEntityException("After Repair photo is required");
        }
        if (submittedTimestamp.isAfter(Instant.now().plusSeconds(60))) {
            throw new UnprocessableEntityException("Completion time cannot be in the future");
        }
        if (wo.getCreatedAt() != null && submittedTimestamp.isBefore(wo.getCreatedAt())) {
            throw new UnprocessableEntityException("Completion time cannot be before assignment");
        }

        WaterIssue issue = wo.getIssue();
        String beforeEvidenceUrl = resolveBeforePhotoUrl(wo, issue, beforeFile);

        String afterFilename = fileStorageService.storeImage(afterFile);
        String afterEvidenceUrl = "/api/work-orders/" + workOrderId + "/evidence/" + afterFilename;

        Resolution existingResolution = resolutionRepository.findByWorkOrderId(wo.getId()).orElse(null);
        int historyCount = verificationRepository != null
                ? (int) verificationRepository.countByWorkOrderId(wo.getId())
                : 0;
        int nextSubmissionNumber = existingResolution != null
                ? Math.max(existingResolution.getSubmissionCount(), historyCount) + 1
                : historyCount + 1;
        Resolution resolution = existingResolution != null ? existingResolution : new Resolution();
        resolution.setWorkOrder(wo);
        resolution.setRepairNotes(repairNotes.trim());
        resolution.setResolvedAt(submittedTimestamp);
        resolution.setBeforeEvidenceUrl(beforeEvidenceUrl);
        resolution.setEvidenceUrl(afterEvidenceUrl);
        resolution.setVerificationStatus("PENDING_VERIFICATION");
        resolution.setVerifiedByCoordinatorId(null);
        resolution.setVerifiedAt(null);
        resolution.setRejectionReason(null);
        resolution.setSubmissionCount(nextSubmissionNumber);
        Resolution savedRes = resolutionRepository.save(resolution);

        if (verificationRepository != null) {
            RepairVerificationSubmission submission = new RepairVerificationSubmission();
            submission.setWorkOrder(wo);
            submission.setIssue(issue);
            submission.setSubmissionNumber(nextSubmissionNumber);
            submission.setTechnicianId(tech.getId());
            submission.setBeforePhotoUrl(beforeEvidenceUrl);
            submission.setAfterPhotoUrl(afterEvidenceUrl);
            submission.setRepairNotes(repairNotes.trim());
            submission.setSubmittedAt(submittedTimestamp);
            submission.setVerificationStatus("PENDING_VERIFICATION");
            verificationRepository.save(submission);
        }

        IssueStatus oldStatus = wo.getStatus();
        wo.setStatus(IssueStatus.PENDING_VERIFICATION);
        workOrderRepository.save(wo);

        issue.setStatus(IssueStatus.PENDING_VERIFICATION);
        issueRepository.save(issue);

        IssueEvent event = new IssueEvent();
        event.setIssue(issue);
        event.setActorId(tech.getId());
        event.setOldStatus(oldStatus);
        event.setNewStatus(IssueStatus.PENDING_VERIFICATION);
        event.setNote("Repair evidence submitted (#" + nextSubmissionNumber + ") — awaiting coordinator verification: "
                + repairNotes.trim());
        eventRepository.save(event);

        // Notify assigned coordinator and regional supervisors — NEVER notify reporter until coordinator approves
        notifyVerificationCoordinators(wo, issue, tech);

        return new ResolutionResponse(
                savedRes.getId(),
                wo.getId(),
                savedRes.getRepairNotes(),
                savedRes.getResolvedAt(),
                savedRes.getBeforeEvidenceUrl(),
                savedRes.getEvidenceUrl(),
                savedRes.getVerificationStatus(),
                savedRes.getVerifiedByCoordinatorId(),
                savedRes.getVerifiedAt(),
                savedRes.getRejectionReason(),
                savedRes.getSubmissionCount(),
                savedRes.getCreatedAt(),
                "Repair evidence submitted successfully. Waiting for coordinator verification."
        );
    }

    private String resolveBeforePhotoUrl(WorkOrder wo, WaterIssue issue, MultipartFile beforeFile) {
        if (beforeFile != null && !beforeFile.isEmpty()) {
            String filename = fileStorageService.storeImage(beforeFile);
            IssueMedia media = new IssueMedia();
            media.setIssue(issue);
            media.setFileUrl("/api/work-orders/" + wo.getId() + "/evidence/" + filename);
            media.setMediaType("BEFORE_REPAIR");
            media.setUploadedAt(Instant.now());
            return mediaRepository.save(media).getFileUrl();
        }

        Instant cutoffRejectedAt = null;
        if (verificationRepository != null) {
            RepairVerificationSubmission latest = verificationRepository
                    .findFirstByWorkOrderIdOrderBySubmissionNumberDesc(wo.getId())
                    .orElse(null);
            if (latest != null && "REJECTED".equals(latest.getVerificationStatus())) {
                cutoffRejectedAt = latest.getVerifiedAt();
            }
        }
        final Instant minUploadedAt = cutoffRejectedAt;
        return mediaRepository.findByIssueIdOrderByUploadedAtAsc(issue.getId()).stream()
                .filter(m -> "BEFORE_REPAIR".equals(m.getMediaType()))
                .filter(m -> minUploadedAt == null || (m.getUploadedAt() != null && m.getUploadedAt().isAfter(minUploadedAt)))
                .reduce((first, second) -> second)
                .map(IssueMedia::getFileUrl)
                .orElseThrow(() -> new UnprocessableEntityException(
                        minUploadedAt != null
                                ? "A new Before Repair photo and After Repair photo are required for rework resubmission"
                                : "Both Before Repair and After Repair photos are required"));
    }

    private void notifyVerificationCoordinators(WorkOrder wo, WaterIssue issue, User tech) {
        String msg = String.format(
                "Repair Verification Required: Technician %s submitted before/after evidence for Issue #%d (Work Order #%d).",
                tech.getName(), issue.getId(), wo.getId());
        List<User> coordinators = userRepository.findByRole(Role.COORDINATOR);
        List<Long> notifiedIds = new java.util.ArrayList<>();
        if (wo.getAssignedBy() != null) {
            notificationService.notifyUser(wo.getAssignedBy(), msg, "VERIFICATION_REQUIRED", NotificationPriority.HIGH);
            notifiedIds.add(wo.getAssignedBy());
        }
        for (User coord : coordinators) {
            if (coord.getAccountStatus() == AccountStatus.ACTIVE
                    && RegionScopeHelper.matchesIssueRegion(coord, issue)
                    && !notifiedIds.contains(coord.getId())) {
                notificationService.notifyUser(coord.getId(), msg, "VERIFICATION_REQUIRED", NotificationPriority.HIGH);
                notifiedIds.add(coord.getId());
            }
        }
    }

    public byte[] getEvidenceBytes(Long workOrderId, String filename, String callerEmail) {
        User caller = getUserByEmail(callerEmail);
        WorkOrder wo = workOrderRepository.findById(workOrderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Work order not found"));

        boolean isCoordinator = caller.getRole() == Role.COORDINATOR;
        boolean isAssignedTech = caller.getRole() == Role.TECHNICIAN && wo.getTechnicianId().equals(caller.getId());
        boolean isOwningReporter = caller.getRole() == Role.REPORTER
                && wo.getIssue().getReporterId().equals(caller.getId());

        if (!isCoordinator && !isAssignedTech && !isOwningReporter) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have permission to view this evidence");
        }

        return fileStorageService.loadImage(filename);
    }

    @Transactional
    public void submitOverdueExplanation(Long workOrderId, String explanation, String techEmail) {
        User tech = getUserByEmail(techEmail);
        WorkOrder wo = getAssignedWorkOrder(workOrderId, tech.getId());

        if (wo.getExplanationSubmittedAt() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Overdue explanation already submitted");
        }

        wo.setOverdueExplanation(explanation.trim());
        wo.setExplanationSubmittedAt(Instant.now());
        workOrderRepository.save(wo);

        tech.setAssignmentBlocked(false);
        userRepository.save(tech);

        IssueEvent event = new IssueEvent();
        event.setIssue(wo.getIssue());
        event.setActorId(tech.getId());
        event.setOldStatus(wo.getStatus());
        event.setNewStatus(wo.getStatus());
        event.setNote("Overdue explanation submitted: " + explanation.trim());
        eventRepository.save(event);

        notificationService.notifyUser(
                wo.getAssignedBy(),
                "Technician " + tech.getName() + " submitted an overdue explanation for Work Order #" + wo.getId() + ".",
                "OVERDUE_EXPLANATION",
                NotificationPriority.HIGH
        );
    }

    private User getUserByEmail(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
    }

    private WorkOrder getAssignedWorkOrder(Long workOrderId, Long techId) {
        WorkOrder wo = workOrderRepository.findById(workOrderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Work order not found"));
        if (!wo.getTechnicianId().equals(techId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This work order is not assigned to you");
        }
        return wo;
    }

    private WorkOrderDetailResponse toDetailResponse(WorkOrder wo) {
        WaterIssue issue = wo.getIssue();
        WorkOrderDetailResponse.IssueSummary summary = new WorkOrderDetailResponse.IssueSummary(
                issue.getId(),
                issue.getCategory().name(),
                issue.getDescription(),
                issue.getLatitude(),
                issue.getLongitude(),
                issue.getAddress(),
                issue.getSeverity() != null ? issue.getSeverity().name() : null,
                issue.getPriority() != null ? issue.getPriority().name() : null,
                issue.getStatus().name()
        );

        List<IssueResponse.MediaItem> mediaItems = mediaRepository.findByIssueIdOrderByUploadedAtAsc(issue.getId())
                .stream()
                .map(m -> new IssueResponse.MediaItem(m.getId(), m.getFileUrl(), m.getMediaType(), m.getUploadedAt()))
                .toList();

        List<IssueResponse.EventItem> timeline = eventRepository.findByIssueIdOrderByCreatedAtAsc(issue.getId())
                .stream()
                .map(e -> new IssueResponse.EventItem(
                        e.getId(),
                        e.getOldStatus() != null ? e.getOldStatus().name() : null,
                        e.getNewStatus().name(),
                        e.getNote(),
                        e.getCreatedAt()))
                .toList();

        ResolutionResponse resDto = resolutionRepository.findByWorkOrderId(wo.getId())
                .map(r -> new ResolutionResponse(
                        r.getId(),
                        wo.getId(),
                        r.getRepairNotes(),
                        r.getResolvedAt(),
                        r.getBeforeEvidenceUrl(),
                        r.getEvidenceUrl(),
                        r.getVerificationStatus(),
                        r.getVerifiedByCoordinatorId(),
                        r.getVerifiedAt(),
                        r.getRejectionReason(),
                        r.getSubmissionCount(),
                        r.getCreatedAt(),
                        null))
                .orElse(null);

        List<IssueResponse.VerificationHistoryItem> history = verificationRepository != null
                ? verificationRepository.findByWorkOrderIdOrderBySubmissionNumberAsc(wo.getId()).stream()
                        .map(v -> new IssueResponse.VerificationHistoryItem(
                                v.getId(),
                                v.getSubmissionNumber(),
                                v.getTechnicianId(),
                                userRepository.findById(v.getTechnicianId()).map(User::getName).orElse("Technician #" + v.getTechnicianId()),
                                v.getBeforePhotoUrl(),
                                v.getAfterPhotoUrl(),
                                v.getRepairNotes(),
                                v.getSubmittedAt(),
                                v.getVerificationStatus(),
                                v.getCoordinatorId(),
                                v.getCoordinatorId() != null
                                        ? userRepository.findById(v.getCoordinatorId()).map(User::getName).orElse("Coordinator #" + v.getCoordinatorId())
                                        : null,
                                v.getVerifiedAt(),
                                v.getRejectionReason()))
                        .toList()
                : List.of();

        return new WorkOrderDetailResponse(
                wo.getId(),
                issue.getId(),
                wo.getTechnicianId(),
                wo.getAssignedBy(),
                wo.getDueAt(),
                wo.getStatus().name(),
                wo.getCreatedAt(),
                summary,
                mediaItems,
                timeline,
                resDto,
                history
        );
    }
}
