package com.aquasentinel.service;

import com.aquasentinel.dto.ResolutionResponse;
import com.aquasentinel.dto.UpdateWorkOrderStatusRequest;
import com.aquasentinel.dto.WorkOrderDetailResponse;
import com.aquasentinel.entity.*;
import com.aquasentinel.exception.UnprocessableEntityException;
import com.aquasentinel.repository.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.Map;

@Service
public class TechnicianService {

    private static final Map<IssueStatus, IssueStatus> ALLOWED_NEXT = Map.of(
            IssueStatus.ASSIGNED, IssueStatus.ACCEPTED,
            IssueStatus.ACCEPTED, IssueStatus.INSPECTING,
            IssueStatus.INSPECTING, IssueStatus.IN_PROGRESS
    );

    private final WorkOrderRepository workOrderRepository;
    private final WaterIssueRepository issueRepository;
    private final IssueEventRepository eventRepository;
    private final ResolutionRepository resolutionRepository;
    private final UserRepository userRepository;
    private final FileStorageService fileStorageService;
    private final NotificationService notificationService;

    public TechnicianService(
            WorkOrderRepository workOrderRepository,
            WaterIssueRepository issueRepository,
            IssueEventRepository eventRepository,
            ResolutionRepository resolutionRepository,
            UserRepository userRepository,
            FileStorageService fileStorageService,
            NotificationService notificationService) {
        this.workOrderRepository = workOrderRepository;
        this.issueRepository = issueRepository;
        this.eventRepository = eventRepository;
        this.resolutionRepository = resolutionRepository;
        this.userRepository = userRepository;
        this.fileStorageService = fileStorageService;
        this.notificationService = notificationService;
    }

    public Page<WorkOrderDetailResponse> getMyWorkOrders(String techEmail, Pageable pageable) {
        User tech = getUserByEmail(techEmail);
        return workOrderRepository.findByTechnicianId(tech.getId(), pageable)
                .map(this::toDetailResponse);
    }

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
        WorkOrder wo = getAssignedWorkOrder(workOrderId, tech.getId());

        IssueStatus target = req.getStatus();
        if (target == IssueStatus.RESOLVED) {
            throw new UnprocessableEntityException("RESOLVED must be submitted via the resolution endpoint");
        }

        IssueStatus current = wo.getStatus();
        IssueStatus expectedNext = ALLOWED_NEXT.get(current);
        if (expectedNext == null || expectedNext != target) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Invalid status transition from " + current + " to " + target);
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

        return toDetailResponse(savedWo);
    }

    @Transactional
    public ResolutionResponse submitResolution(
            Long workOrderId,
            String repairNotes,
            Instant resolvedAt,
            MultipartFile file,
            String techEmail) {
        User tech = getUserByEmail(techEmail);
        WorkOrder wo = getAssignedWorkOrder(workOrderId, tech.getId());

        if (wo.getStatus() != IssueStatus.IN_PROGRESS) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Resolution allowed only when work order is IN_PROGRESS");
        }

        if (repairNotes == null || repairNotes.isBlank()) {
            throw new UnprocessableEntityException("Repair notes are required");
        }
        if (resolvedAt == null) {
            throw new UnprocessableEntityException("Completion timestamp (resolvedAt) is required");
        }
        if (file == null || file.isEmpty()) {
            throw new UnprocessableEntityException("Evidence photo is required");
        }
        if (resolvedAt.isAfter(Instant.now())) {
            throw new UnprocessableEntityException("Completion time cannot be in the future");
        }
        if (wo.getCreatedAt() != null && resolvedAt.isBefore(wo.getCreatedAt())) {
            throw new UnprocessableEntityException("Completion time cannot be before assignment");
        }

        String filename = fileStorageService.storeImage(file);
        String evidenceUrl = "/api/work-orders/" + workOrderId + "/evidence/" + filename;

        Resolution resolution = new Resolution();
        resolution.setWorkOrder(wo);
        resolution.setRepairNotes(repairNotes.trim());
        resolution.setResolvedAt(resolvedAt);
        resolution.setEvidenceUrl(evidenceUrl);
        Resolution savedRes = resolutionRepository.save(resolution);

        IssueStatus oldStatus = wo.getStatus();
        wo.setStatus(IssueStatus.RESOLVED);
        workOrderRepository.save(wo);

        WaterIssue issue = wo.getIssue();
        issue.setStatus(IssueStatus.RESOLVED);
        issueRepository.save(issue);

        IssueEvent event = new IssueEvent();
        event.setIssue(issue);
        event.setActorId(tech.getId());
        event.setOldStatus(oldStatus);
        event.setNewStatus(IssueStatus.RESOLVED);
        event.setNote("Repair resolved: " + repairNotes.trim());
        eventRepository.save(event);

        notificationService.notifyUser(issue.getReporterId(),
                "Issue #" + issue.getId() + " has been RESOLVED.");

        return new ResolutionResponse(
                savedRes.getId(),
                wo.getId(),
                savedRes.getRepairNotes(),
                savedRes.getResolvedAt(),
                savedRes.getEvidenceUrl(),
                savedRes.getCreatedAt()
        );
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
                issue.getPriority() != null ? issue.getPriority().name() : null,
                issue.getStatus().name()
        );

        ResolutionResponse resDto = resolutionRepository.findByWorkOrderId(wo.getId())
                .map(r -> new ResolutionResponse(
                        r.getId(), wo.getId(), r.getRepairNotes(), r.getResolvedAt(), r.getEvidenceUrl(), r.getCreatedAt()))
                .orElse(null);

        return new WorkOrderDetailResponse(
                wo.getId(),
                issue.getId(),
                wo.getTechnicianId(),
                wo.getAssignedBy(),
                wo.getDueAt(),
                wo.getStatus().name(),
                wo.getCreatedAt(),
                summary,
                resDto
        );
    }
}
