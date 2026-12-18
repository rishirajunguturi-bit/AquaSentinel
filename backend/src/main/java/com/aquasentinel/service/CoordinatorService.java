package com.aquasentinel.service;

import com.aquasentinel.dto.*;
import com.aquasentinel.entity.*;
import com.aquasentinel.exception.UnprocessableEntityException;
import com.aquasentinel.repository.*;
import jakarta.persistence.criteria.Predicate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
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

    @Value("${app.duplicate.radius-meters:30}")
    private double duplicateRadiusMeters = 30.0;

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
                .map(u -> new TechnicianSummary(
                        u.getId(), u.getName(), u.getBaseAddress(), u.getBaseLat(), u.getBaseLng(), u.isAssignmentBlocked()))
                .toList();
    }

    public List<DuplicateCandidateResponse> getDuplicateCandidates(Long issueId) {
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));

        double lat = issue.getLatitude().doubleValue();
        double lng = issue.getLongitude().doubleValue();
        double latDelta = duplicateRadiusMeters / 111_320.0;
        double lngDelta = duplicateRadiusMeters / (111_320.0 * Math.max(0.01, Math.cos(Math.toRadians(lat))));

        List<WaterIssue> boxCandidates = issueRepository.findDuplicateBoundingBoxCandidates(
                issue.getCategory(),
                issueId,
                List.of(IssueStatus.DUPLICATE, IssueStatus.RESOLVED),
                BigDecimal.valueOf(lat - latDelta),
                BigDecimal.valueOf(lat + latDelta),
                BigDecimal.valueOf(lng - lngDelta),
                BigDecimal.valueOf(lng + lngDelta)
        );

        return boxCandidates.stream()
                .map(c -> {
                    double dist = haversineMeters(
                            lat, lng,
                            c.getLatitude().doubleValue(), c.getLongitude().doubleValue());
                    return new DuplicateCandidateResponse(
                            c.getId(),
                            c.getAddress(),
                            c.getStatus().name(),
                            c.getCreatedAt(),
                            Math.round(dist * 10.0) / 10.0,
                            !c.getReporterId().equals(issue.getReporterId())
                    );
                })
                .filter(c -> c.distanceMeters() <= duplicateRadiusMeters)
                .sorted(Comparator.comparingDouble(DuplicateCandidateResponse::distanceMeters))
                .limit(10)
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
            if (canonical.getStatus() == IssueStatus.DUPLICATE || canonical.getStatus() == IssueStatus.RESOLVED) {
                throw new UnprocessableEntityException("Cannot link to a DUPLICATE or RESOLVED issue");
            }
            if (canonical.getCategory() != issue.getCategory()) {
                throw new UnprocessableEntityException("Duplicate must have the same category");
            }
            double dist = haversineMeters(
                    issue.getLatitude().doubleValue(), issue.getLongitude().doubleValue(),
                    canonical.getLatitude().doubleValue(), canonical.getLongitude().doubleValue());
            if (dist > duplicateRadiusMeters) {
                throw new UnprocessableEntityException("Original issue is outside the " + (int) duplicateRadiusMeters + " m radius");
            }

            issue.setDuplicateOf(canonical);
            issue.setStatus(IssueStatus.DUPLICATE);
            WaterIssue saved = issueRepository.save(issue);

            String distanceText = String.format("%.1f m", dist);
            saveEvent(saved, coordinatorId, oldStatus, IssueStatus.DUPLICATE,
                    req.getNote() != null ? req.getNote() : "Marked duplicate of #" + canonical.getId() + " (" + distanceText + ")");
            notificationService.notifyUser(saved.getReporterId(),
                    "Issue #" + saved.getId() + " was linked as a duplicate of #" + canonical.getId() + ".");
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
        if (technician.isAssignmentBlocked()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Technician is blocked due to an overdue escalated work order");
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

    @Transactional
    public void sendReporterUpdate(Long issueId, String message, String coordinatorEmail) {
        Long coordinatorId = getUserIdByEmail(coordinatorEmail);
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));

        String trimmed = message.trim();
        saveEvent(issue, coordinatorId, issue.getStatus(), issue.getStatus(), "Coordinator update: " + trimmed);
        notificationService.notifyUser(issue.getReporterId(),
                "Update on Issue #" + issue.getId() + ": " + trimmed);
    }

    private double haversineMeters(double lat1, double lon1, double lat2, double lon2) {
        double r = 6_371_000.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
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
                List.of(),
                List.of(),
                null,
                null,
                null
        );
    }
}
