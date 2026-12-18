package com.aquasentinel.service;

import com.aquasentinel.dto.*;
import com.aquasentinel.entity.*;
import com.aquasentinel.exception.UnprocessableEntityException;
import com.aquasentinel.repository.*;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;

@Service
public class CoordinatorService {

    private static final List<IssueStatus> ACTIVE_WORK_ORDER_STATUSES = List.of(
            IssueStatus.ASSIGNED,
            IssueStatus.ACCEPTED,
            IssueStatus.INSPECTING,
            IssueStatus.IN_PROGRESS
    );

    private final WaterIssueRepository issueRepository;
    private final IssueEventRepository eventRepository;
    private final WorkOrderRepository workOrderRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    public CoordinatorService(
            WaterIssueRepository issueRepository,
            IssueEventRepository eventRepository,
            WorkOrderRepository workOrderRepository,
            UserRepository userRepository,
            NotificationService notificationService) {
        this.issueRepository = issueRepository;
        this.eventRepository = eventRepository;
        this.workOrderRepository = workOrderRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
    }

    public Page<IssueResponse> listIssues(
            IssueStatus status,
            IssueCategory category,
            Priority priority,
            String area,
            String q,
            Pageable pageable) {

        Specification<WaterIssue> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (category != null) {
                predicates.add(cb.equal(root.get("category"), category));
            }
            if (priority != null) {
                predicates.add(cb.equal(root.get("priority"), priority));
            }
            if (area != null && !area.isBlank()) {
                predicates.add(cb.like(cb.lower(root.get("address")), "%" + area.trim().toLowerCase() + "%"));
            }
            if (q != null && !q.isBlank()) {
                String pattern = "%" + q.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("description")), pattern),
                        cb.like(cb.lower(root.get("address")), pattern)
                ));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        return issueRepository.findAll(spec, pageable).map(this::toIssueResponse);
    }

    public List<TechnicianSummary> listTechnicians() {
        return userRepository.findByRole(Role.TECHNICIAN).stream()
                .map(u -> new TechnicianSummary(u.getId(), u.getName()))
                .toList();
    }

    @Transactional
    public IssueResponse triageIssue(Long issueId, TriageRequest req, String coordinatorEmail) {
        Long coordinatorId = getUserIdByEmail(coordinatorEmail);
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));

        boolean hasDuplicate = req.getDuplicateOf() != null;
        boolean hasPriority = req.getPriority() != null;

        if (hasDuplicate == hasPriority) {
            throw new UnprocessableEntityException("Provide either priority or duplicateOf, not both or neither");
        }

        IssueStatus oldStatus = issue.getStatus();

        if (hasDuplicate) {
            if (oldStatus != IssueStatus.OPEN && oldStatus != IssueStatus.TRIAGED && oldStatus != IssueStatus.REOPENED) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Cannot mark issue as DUPLICATE from status " + oldStatus);
            }
            if (req.getDuplicateOf().equals(issueId)) {
                throw new UnprocessableEntityException("An issue cannot be a duplicate of itself");
            }
            WaterIssue canonical = issueRepository.findById(req.getDuplicateOf())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Canonical issue not found"));
            if (canonical.getStatus() == IssueStatus.DUPLICATE) {
                throw new UnprocessableEntityException("Cannot link to another DUPLICATE issue");
            }

            issue.setDuplicateOf(canonical);
            issue.setStatus(IssueStatus.DUPLICATE);
            WaterIssue saved = issueRepository.save(issue);

            saveEvent(saved, coordinatorId, oldStatus, IssueStatus.DUPLICATE,
                    req.getNote() != null ? req.getNote() : "Marked duplicate of #" + canonical.getId());
            notificationService.notifyUser(saved.getReporterId(),
                    "Issue #" + saved.getId() + " was marked as DUPLICATE of #" + canonical.getId() + ".");
            return toIssueResponse(saved);
        }

        // Priority triage -> TRIAGED
        if (oldStatus != IssueStatus.OPEN && oldStatus != IssueStatus.REOPENED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cannot triage issue from status " + oldStatus);
        }

        issue.setPriority(req.getPriority());
        issue.setStatus(IssueStatus.TRIAGED);
        WaterIssue saved = issueRepository.save(issue);

        saveEvent(saved, coordinatorId, oldStatus, IssueStatus.TRIAGED,
                req.getNote() != null ? req.getNote() : "Triaged with priority " + req.getPriority());
        notificationService.notifyUser(saved.getReporterId(),
                "Issue #" + saved.getId() + " was triaged (priority: " + req.getPriority() + ").");
        return toIssueResponse(saved);
    }

    @Transactional
    public WorkOrderResponse assignIssue(Long issueId, AssignRequest req, String coordinatorEmail) {
        Long coordinatorId = getUserIdByEmail(coordinatorEmail);
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));

        if (issue.getStatus() != IssueStatus.TRIAGED || issue.getPriority() == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Issue must be TRIAGED with priority set before assignment");
        }

        if (workOrderRepository.existsByIssueIdAndStatusIn(issueId, ACTIVE_WORK_ORDER_STATUSES)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Issue already has an active work order");
        }

        User technician = userRepository.findById(req.getTechnicianId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Technician not found"));
        if (technician.getRole() != Role.TECHNICIAN) {
            throw new UnprocessableEntityException("Assigned user must have TECHNICIAN role");
        }

        IssueStatus oldStatus = issue.getStatus();
        issue.setStatus(IssueStatus.ASSIGNED);
        WaterIssue savedIssue = issueRepository.save(issue);

        WorkOrder wo = new WorkOrder();
        wo.setIssue(savedIssue);
        wo.setTechnicianId(technician.getId());
        wo.setAssignedBy(coordinatorId);
        wo.setDueAt(req.getDueAt());
        wo.setStatus(IssueStatus.ASSIGNED);
        WorkOrder savedWo = workOrderRepository.save(wo);

        saveEvent(savedIssue, coordinatorId, oldStatus, IssueStatus.ASSIGNED,
                "Assigned to technician " + technician.getName());
        notificationService.notifyUser(savedIssue.getReporterId(),
                "Issue #" + savedIssue.getId() + " was assigned to a technician.");

        return new WorkOrderResponse(
                savedWo.getId(),
                savedIssue.getId(),
                savedWo.getTechnicianId(),
                savedWo.getAssignedBy(),
                savedWo.getDueAt(),
                savedWo.getStatus().name(),
                savedWo.getCreatedAt()
        );
    }

    private Long getUserIdByEmail(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"))
                .getId();
    }

    private void saveEvent(WaterIssue issue, Long actorId, IssueStatus oldStatus, IssueStatus newStatus, String note) {
        IssueEvent event = new IssueEvent();
        event.setIssue(issue);
        event.setActorId(actorId);
        event.setOldStatus(oldStatus);
        event.setNewStatus(newStatus);
        event.setNote(note);
        eventRepository.save(event);
    }

    private IssueResponse toIssueResponse(WaterIssue issue) {
        return new IssueResponse(
                issue.getId(),
                issue.getReporterId(),
                issue.getCategory().name(),
                issue.getDescription(),
                issue.getLatitude(),
                issue.getLongitude(),
                issue.getAddress(),
                issue.getSeverity(),
                issue.getPriority() != null ? issue.getPriority().name() : null,
                issue.getStatus().name(),
                issue.getObservedAt(),
                issue.getReopenCount(),
                issue.getCreatedAt(),
                issue.getUpdatedAt(),
                List.of(),
                List.of(),
                null
        );
    }
}
