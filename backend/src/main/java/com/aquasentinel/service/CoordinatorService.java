package com.aquasentinel.service;

import com.aquasentinel.dto.*;
import com.aquasentinel.entity.*;
import com.aquasentinel.exception.UnprocessableEntityException;
import com.aquasentinel.repository.*;
import jakarta.persistence.criteria.Predicate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Lazy;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class CoordinatorService {

    private static final List<IssueStatus> ACTIVE_WORK_ORDER_STATUSES = List.of(
            IssueStatus.ASSIGNED,
            IssueStatus.ACCEPTED,
            IssueStatus.INSPECTING,
            IssueStatus.IN_PROGRESS,
            IssueStatus.PENDING_VERIFICATION,
            IssueStatus.REWORK_REQUIRED
    );

    private final WaterIssueRepository issueRepository;
    private final IssueEventRepository eventRepository;
    private final WorkOrderRepository workOrderRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private LeakMlAnalyzer leakMlAnalyzer;
    private UserWarningRepository userWarningRepository;
    private AutomatedWorkflowService automatedWorkflowService;
    private ResolutionRepository resolutionRepository;
    private RepairVerificationSubmissionRepository verificationRepository;

    @Value("${app.duplicate.radius-meters:30}")
    private double duplicateRadiusMeters = 30.0;

    @Value("${app.ml.visual-duplicate-threshold:0.75}")
    private double visualDuplicateThreshold = 0.75;

    @Value("${app.ml.visual-duplicate-radius-meters:150}")
    private double visualDuplicateRadiusMeters = 150.0;

    @Value("${app.automation.max-technician-workload:5}")
    private int maxTechnicianWorkload = 5;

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

    public CoordinatorService(
            WaterIssueRepository issueRepository,
            IssueEventRepository eventRepository,
            WorkOrderRepository workOrderRepository,
            UserRepository userRepository,
            NotificationService notificationService,
            LeakMlAnalyzer leakMlAnalyzer) {
        this(issueRepository, eventRepository, workOrderRepository, userRepository, notificationService);
        this.leakMlAnalyzer = leakMlAnalyzer;
    }

    @Autowired
    public CoordinatorService(
            WaterIssueRepository issueRepository,
            IssueEventRepository eventRepository,
            WorkOrderRepository workOrderRepository,
            UserRepository userRepository,
            NotificationService notificationService,
            @Autowired(required = false) LeakMlAnalyzer leakMlAnalyzer,
            @Autowired(required = false) UserWarningRepository userWarningRepository) {
        this(issueRepository, eventRepository, workOrderRepository, userRepository, notificationService, leakMlAnalyzer);
        this.userWarningRepository = userWarningRepository;
    }

    @Autowired(required = false)
    public void setAutomatedWorkflowService(@Lazy AutomatedWorkflowService automatedWorkflowService) {
        this.automatedWorkflowService = automatedWorkflowService;
    }

    @Autowired(required = false)
    public void setResolutionRepository(ResolutionRepository resolutionRepository) {
        this.resolutionRepository = resolutionRepository;
    }

    @Autowired(required = false)
    public void setVerificationRepository(RepairVerificationSubmissionRepository verificationRepository) {
        this.verificationRepository = verificationRepository;
    }

    public Page<IssueResponse> listIssues(
            IssueStatus status,
            IssueCategory category,
            Priority priority,
            String area,
            String q,
            Pageable pageable) {
        return listIssues(status, category, priority, area, q, pageable, null);
    }

    public Page<IssueResponse> listIssues(
            IssueStatus status,
            IssueCategory category,
            Priority priority,
            String area,
            String q,
            Pageable pageable,
            String coordinatorEmail) {

        User caller = coordinatorEmail != null ? getCoordinatorByEmail(coordinatorEmail) : null;
        boolean restrictRegion = caller != null && !RegionScopeHelper.isPrimaryCoordinator(caller);
        List<String> regionTokens = restrictRegion ? RegionScopeHelper.regionTokens(caller) : List.of();
        if (restrictRegion && regionTokens.isEmpty()) {
            return Page.empty(pageable);
        }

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
            if (restrictRegion) {
                List<Predicate> regionPredicates = new ArrayList<>();
                for (String token : regionTokens) {
                    String pattern = "%" + token + "%";
                    regionPredicates.add(cb.like(cb.lower(root.get("address")), pattern));
                    regionPredicates.add(cb.like(cb.lower(root.get("landmark")), pattern));
                }
                predicates.add(cb.or(regionPredicates.toArray(new Predicate[0])));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<WaterIssue> page = issueRepository.findAll(spec, pageable);
        List<Long> reporterIds = page.getContent().stream()
                .map(WaterIssue::getReporterId)
                .filter(id -> id != null)
                .distinct()
                .toList();
        Map<Long, User> reporterMap = new java.util.HashMap<>();
        if (!reporterIds.isEmpty()) {
            userRepository.findAllById(reporterIds).forEach(u -> reporterMap.put(u.getId(), u));
        }
        return page.map(issue -> toIssueResponse(issue, reporterMap));
    }

    @Transactional(readOnly = true)
    public List<TechnicianSummary> listTechnicians() {
        return listTechnicians(null);
    }

    @Transactional(readOnly = true)
    public List<TechnicianSummary> listTechnicians(String coordinatorEmail) {
        User caller = coordinatorEmail != null ? getCoordinatorByEmail(coordinatorEmail) : null;
        List<User> technicians = userRepository.findByRole(Role.TECHNICIAN).stream()
                .filter(u -> u.getAccountStatus() == AccountStatus.ACTIVE)
                .filter(u -> caller == null || RegionScopeHelper.matchesAddressText(caller, u.getBaseAddress()))
                .toList();
        if (technicians.isEmpty()) {
            return List.of();
        }

        List<Long> techIds = technicians.stream().map(User::getId).toList();
        Map<Long, List<WorkOrder>> pendingByTech = workOrderRepository
                .findByTechnicianIdInAndStatusInOrderByDueAtAsc(techIds, ACTIVE_WORK_ORDER_STATUSES)
                .stream()
                .collect(java.util.stream.Collectors.groupingBy(WorkOrder::getTechnicianId));

        Map<Long, Long> completedCounts = new java.util.HashMap<>();
        for (Object[] row : workOrderRepository.countGroupedByTechnicianIdInAndStatus(techIds, IssueStatus.RESOLVED)) {
            if (row != null && row.length >= 2 && row[0] instanceof Long techId && row[1] instanceof Number count) {
                completedCounts.put(techId, count.longValue());
            }
        }

        return technicians.stream()
                .map(u -> {
                    List<WorkOrder> pendingOrders = pendingByTech.getOrDefault(u.getId(), List.of());
                    long completedCount = completedCounts.getOrDefault(u.getId(), 0L);
                    List<TechnicianSummary.PendingTaskItem> pendingTasks = pendingOrders.stream()
                            .map(wo -> {
                                WaterIssue issue = wo.getIssue();
                                return new TechnicianSummary.PendingTaskItem(
                                        wo.getId(),
                                        issue != null ? issue.getId() : null,
                                        issue != null && issue.getCategory() != null ? issue.getCategory().name() : null,
                                        issue != null && issue.getPriority() != null ? issue.getPriority().name() : null,
                                        wo.getStatus() != null ? wo.getStatus().name() : null,
                                        issue != null ? issue.getAddress() : null,
                                        issue != null ? issue.getLandmark() : null,
                                        wo.getDueAt()
                                );
                            })
                            .toList();
                    return new TechnicianSummary(
                            u.getId(),
                            u.getName(),
                            u.getBaseAddress(),
                            u.getBaseLat(),
                            u.getBaseLng(),
                            u.isAssignmentBlocked(),
                            pendingOrders.size(),
                            completedCount,
                            u.getAccountStatus().name(),
                            u.getPhone(),
                            pendingTasks);
                })
                .sorted(Comparator.comparing(TechnicianSummary::blocked)
                        .thenComparingLong(TechnicianSummary::activeWorkload)
                        .thenComparing(Comparator.comparingLong(TechnicianSummary::completedCount).reversed())
                        .thenComparing(TechnicianSummary::name, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
                .toList();
    }

    public List<DuplicateCandidateResponse> getDuplicateCandidates(Long issueId) {
        return getDuplicateCandidates(issueId, null);
    }

    public List<DuplicateCandidateResponse> getDuplicateCandidates(Long issueId, String coordinatorEmail) {
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));
        User caller = coordinatorEmail != null ? getCoordinatorByEmail(coordinatorEmail) : null;
        if (caller != null) {
            RegionScopeHelper.assertCanManageIssue(caller, issue);
        }

        double lat = issue.getLatitude().doubleValue();
        double lng = issue.getLongitude().doubleValue();
        boolean hasEmbedding = leakMlAnalyzer != null && issue.getMlEmbedding() != null && !issue.getMlEmbedding().isBlank();
        double searchRadius = hasEmbedding ? Math.max(duplicateRadiusMeters, visualDuplicateRadiusMeters) : duplicateRadiusMeters;
        double latDelta = searchRadius / 111_320.0;
        double lngDelta = searchRadius / (111_320.0 * Math.max(0.01, Math.cos(Math.toRadians(lat))));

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
                .filter(c -> !"CONFIRMED_FAKE".equals(c.getMlModerationStatus()))
                .filter(c -> caller == null || RegionScopeHelper.matchesIssueRegion(caller, c))
                .map(c -> {
                    double dist = haversineMeters(
                            lat, lng,
                            c.getLatitude().doubleValue(), c.getLongitude().doubleValue());
                    double roundedDist = Math.round(dist * 10.0) / 10.0;
                    double visualSim = (leakMlAnalyzer != null && issue.getMlEmbedding() != null && c.getMlEmbedding() != null)
                            ? leakMlAnalyzer.cosineSimilarity(issue.getMlEmbedding(), c.getMlEmbedding())
                            : 0.0;
                    double visualPct = Math.round(visualSim * 1000.0) / 10.0;
                    boolean withinGps = dist <= duplicateRadiusMeters;
                    boolean visualMatch = dist <= visualDuplicateRadiusMeters && visualSim >= visualDuplicateThreshold;
                    if (!withinGps && !visualMatch) {
                        return null;
                    }
                    double gpsScore = Math.max(0.0, 100.0 * (1.0 - (dist / Math.max(searchRadius, 1.0))));
                    double combined = visualSim > 0.0
                            ? Math.round((gpsScore * 0.55 + visualPct * 0.45) * 10.0) / 10.0
                            : Math.round(gpsScore * 10.0) / 10.0;
                    String reason = withinGps && visualMatch
                            ? String.format("Within %.0fm & visual match (%.0f%%)", duplicateRadiusMeters, visualPct)
                            : withinGps
                                    ? String.format("Within %.0fm radius", duplicateRadiusMeters)
                                    : String.format("Visual image match (%.0f%%) within %.0fm", visualPct, visualDuplicateRadiusMeters);
                    return new DuplicateCandidateResponse(
                            c.getId(),
                            c.getAddress(),
                            c.getStatus().name(),
                            c.getCreatedAt(),
                            roundedDist,
                            !c.getReporterId().equals(issue.getReporterId()),
                            visualPct,
                            combined,
                            reason,
                            c.getCategory().name()
                    );
                })
                .filter(c -> c != null)
                .sorted(Comparator.comparingDouble(DuplicateCandidateResponse::combinedScore).reversed()
                        .thenComparingDouble(DuplicateCandidateResponse::distanceMeters))
                .limit(10)
                .toList();
    }

    @Transactional
    public IssueResponse triageIssue(Long issueId, TriageRequest req, String coordinatorEmail) {
        User coordinator = getCoordinatorByEmail(coordinatorEmail);
        ProfileCompletionHelper.assertComplete(coordinator);
        Long coordinatorId = coordinator.getId();
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));
        RegionScopeHelper.assertCanManageIssue(coordinator, issue);
        if ("CONFIRMED_FAKE".equals(issue.getMlModerationStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Issue was confirmed fake and cannot be triaged");
        }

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
            double visualSim = (leakMlAnalyzer != null && issue.getMlEmbedding() != null && canonical.getMlEmbedding() != null)
                    ? leakMlAnalyzer.cosineSimilarity(issue.getMlEmbedding(), canonical.getMlEmbedding())
                    : 0.0;
            boolean allowedByVisual = dist <= visualDuplicateRadiusMeters && visualSim >= visualDuplicateThreshold;
            if (dist > duplicateRadiusMeters && !allowedByVisual) {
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
        User coordinator = getCoordinatorByEmail(coordinatorEmail);
        ProfileCompletionHelper.assertComplete(coordinator);
        Long coordinatorId = coordinator.getId();
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));
        RegionScopeHelper.assertCanManageIssue(coordinator, issue);
        if ("CONFIRMED_FAKE".equals(issue.getMlModerationStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Issue was confirmed fake and cannot be assigned");
        }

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
        notificationService.notifyUser(technician.getId(),
                "You were assigned Work Order #" + savedWo.getId() + " for Issue #" + savedIssue.getId() + ".");
        savedIssue.setAiEscalated(false);
        issueRepository.save(savedIssue);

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

    /**
     * Supervisor control: override AI-assigned or triaged priority/severity at any non-terminal stage.
     */
    @Transactional
    public IssueResponse overridePriority(Long issueId, TriageRequest req, String coordinatorEmail) {
        User coordinator = getCoordinatorByEmail(coordinatorEmail);
        ProfileCompletionHelper.assertComplete(coordinator);
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));
        RegionScopeHelper.assertCanManageIssue(coordinator, issue);

        if (req.getPriority() == null) {
            throw new UnprocessableEntityException("Priority is required to override severity");
        }
        if (issue.getStatus() == IssueStatus.RESOLVED || issue.getStatus() == IssueStatus.DUPLICATE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Cannot override priority on a RESOLVED or DUPLICATE issue");
        }
        if ("CONFIRMED_FAKE".equals(issue.getMlModerationStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Issue was confirmed fake");
        }

        Priority previous = issue.getPriority();
        IssueStatus oldStatus = issue.getStatus();
        issue.setPriority(req.getPriority());
        if (oldStatus == IssueStatus.OPEN || oldStatus == IssueStatus.REOPENED) {
            issue.setStatus(IssueStatus.TRIAGED);
        }
        WaterIssue saved = issueRepository.save(issue);

        String note = req.getNote() != null && !req.getNote().isBlank()
                ? "Supervisor priority override (" + previous + " -> " + req.getPriority() + "): " + req.getNote().trim()
                : "Supervisor overrode priority from " + (previous != null ? previous : "Untriaged") + " to " + req.getPriority();
        saveEvent(saved, coordinator.getId(), oldStatus, saved.getStatus(), note);
        notificationService.notifyUser(saved.getReporterId(),
                "Coordinator updated Issue #" + saved.getId() + " priority to " + req.getPriority() + ".");

        workOrderRepository.findFirstByIssueIdOrderByCreatedAtDesc(saved.getId()).ifPresent(wo -> {
            if (ACTIVE_WORK_ORDER_STATUSES.contains(wo.getStatus())) {
                notificationService.notifyUser(wo.getTechnicianId(),
                        "Supervisor updated Issue #" + saved.getId() + " priority to " + req.getPriority() + ".",
                        "PRIORITY_OVERRIDE",
                        req.getPriority() == Priority.CRITICAL ? NotificationPriority.URGENT : NotificationPriority.HIGH);
            }
        });

        return toIssueResponse(saved);
    }

    /**
     * Supervisor control: reassign an automatically or manually dispatched issue to another technician.
     */
    @Transactional
    public WorkOrderResponse reassignTechnician(Long issueId, AssignRequest req, String coordinatorEmail) {
        User coordinator = getCoordinatorByEmail(coordinatorEmail);
        ProfileCompletionHelper.assertComplete(coordinator);
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));
        RegionScopeHelper.assertCanManageIssue(coordinator, issue);

        if (issue.getStatus() == IssueStatus.RESOLVED || issue.getStatus() == IssueStatus.DUPLICATE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Cannot reassign a RESOLVED or DUPLICATE issue");
        }
        if ("CONFIRMED_FAKE".equals(issue.getMlModerationStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Issue was confirmed fake");
        }
        if (issue.getPriority() == null) {
            issue.setPriority(Priority.valueOf(TriageSuggestionHelper.suggestPriority(issue, leakMlAnalyzer).priority()));
        }

        User newTech = userRepository.findById(req.getTechnicianId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Technician not found"));
        if (newTech.getRole() != Role.TECHNICIAN || newTech.getAccountStatus() != AccountStatus.ACTIVE) {
            throw new UnprocessableEntityException("Target user must be an ACTIVE TECHNICIAN");
        }
        if (newTech.isAssignmentBlocked()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Technician is blocked due to an overdue escalated work order");
        }

        WorkOrder activeWo = workOrderRepository.findFirstByIssueIdOrderByCreatedAtDesc(issueId).orElse(null);
        Long previousTechId = activeWo != null ? activeWo.getTechnicianId() : null;
        IssueStatus oldStatus = issue.getStatus();

        WorkOrder woToSave = (activeWo != null && ACTIVE_WORK_ORDER_STATUSES.contains(activeWo.getStatus()))
                ? activeWo
                : new WorkOrder();
        woToSave.setIssue(issue);
        woToSave.setTechnicianId(newTech.getId());
        woToSave.setAssignedBy(coordinator.getId());
        woToSave.setDueAt(req.getDueAt());
        woToSave.setStatus(IssueStatus.ASSIGNED);
        WorkOrder savedWo = workOrderRepository.save(woToSave);

        issue.setStatus(IssueStatus.ASSIGNED);
        issue.setAiAutoAssigned(false);
        issue.setAiEscalated(false);
        issue.setAiWorkflowSummary("Supervisor assigned/reassigned to " + newTech.getName());
        WaterIssue savedIssue = issueRepository.save(issue);

        String eventNote = previousTechId != null && !previousTechId.equals(newTech.getId())
                ? "Supervisor reassigned work order #" + savedWo.getId() + " to technician " + newTech.getName()
                : "Supervisor assigned work order #" + savedWo.getId() + " to technician " + newTech.getName();
        saveEvent(savedIssue, coordinator.getId(), oldStatus, IssueStatus.ASSIGNED, eventNote);

        if (previousTechId != null && !previousTechId.equals(newTech.getId())) {
            notificationService.notifyUser(previousTechId,
                    "Work Order #" + savedWo.getId() + " for Issue #" + savedIssue.getId() + " was reassigned by supervisor.");
        }
        notificationService.notifyUser(newTech.getId(),
                "Supervisor assigned Work Order #" + savedWo.getId() + " for Issue #" + savedIssue.getId()
                        + " (" + savedIssue.getPriority() + " priority).",
                "SUPERVISOR_ASSIGNED",
                NotificationPriority.HIGH);
        notificationService.notifyUser(savedIssue.getReporterId(),
                "Issue #" + savedIssue.getId() + " is now assigned to technician " + newTech.getName() + ".");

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

    public Map<String, Object> getAutomationOverview(String coordinatorEmail) {
        User caller = getCoordinatorByEmail(coordinatorEmail);
        List<WaterIssue> scoped = issueRepository.findAll().stream()
                .filter(i -> RegionScopeHelper.matchesIssueRegion(caller, i))
                .toList();

        long verifiedCount = scoped.stream().filter(i -> "POSITIVE".equals(i.getMlVerificationStatus())).count();
        long autoAssignedCount = scoped.stream().filter(WaterIssue::isAiAutoAssigned).count();
        long escalatedCount = scoped.stream()
                .filter(i -> i.isAiEscalated() && i.getStatus() != IssueStatus.RESOLVED && i.getStatus() != IssueStatus.DUPLICATE)
                .count();
        long pendingMlReviewCount = scoped.stream()
                .filter(i -> i.isMlManualReviewRequired() || "PENDING_VERIFICATION".equals(i.getMlModerationStatus()))
                .count();
        long confirmedFakeCount = scoped.stream().filter(i -> "CONFIRMED_FAKE".equals(i.getMlModerationStatus())).count();
        long pendingRepairVerificationCount = scoped.stream().filter(i -> i.getStatus() == IssueStatus.PENDING_VERIFICATION).count();

        List<TechnicianSummary> technicians = listTechnicians(coordinatorEmail);
        long availableTechnicians = technicians.stream()
                .filter(t -> !t.blocked() && t.activeWorkload() < maxTechnicianWorkload)
                .count();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("scopedIssues", scoped.size());
        res.put("verifiedByMl", verifiedCount);
        res.put("autoAssigned", autoAssignedCount);
        res.put("escalated", escalatedCount);
        res.put("pendingMlReview", pendingMlReviewCount);
        res.put("confirmedFake", confirmedFakeCount);
        res.put("pendingRepairVerifications", pendingRepairVerificationCount);
        res.put("availableTechnicians", availableTechnicians);
        res.put("totalRegionalTechnicians", technicians.size());
        res.put("modelVersion", leakMlAnalyzer != null ? leakMlAnalyzer.getModelVersion() : "aquasentinel-mobilenetv3-binary-v2");
        return res;
    }

    @Transactional
    public void sendReporterUpdate(Long issueId, String message, String coordinatorEmail) {
        User coordinator = getCoordinatorByEmail(coordinatorEmail);
        ProfileCompletionHelper.assertComplete(coordinator);
        Long coordinatorId = coordinator.getId();
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));
        RegionScopeHelper.assertCanManageIssue(coordinator, issue);

        String trimmed = message.trim();
        saveEvent(issue, coordinatorId, issue.getStatus(), issue.getStatus(), "Coordinator update: " + trimmed);
        notificationService.notifyUser(issue.getReporterId(),
                "Update on Issue #" + issue.getId() + ": " + trimmed);
    }

    /**
     * Requires coordinator verification before counting a suspicious ML-flagged image as a violation.
     * Strike 1 -> FIRST_WARNING, Strike 2 -> FINAL_WARNING, Strike 3 -> PERMANENT_BAN.
     */
    @Transactional
    public IssueResponse moderateMlReport(Long issueId, MlModerationRequest req, String coordinatorEmail) {
        User coordinator = getCoordinatorByEmail(coordinatorEmail);
        ProfileCompletionHelper.assertComplete(coordinator);
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));
        RegionScopeHelper.assertCanManageIssue(coordinator, issue);

        String decision = req.decision().trim().toUpperCase();
        String note = req.note() != null && !req.note().isBlank() ? req.note().trim() : null;

        if ("APPROVE_GENUINE".equals(decision)) {
            if ("CONFIRMED_FAKE".equals(issue.getMlModerationStatus())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Violation strike has already been recorded for this issue");
            }
            issue.setMlModerationStatus("APPROVED_GENUINE");
            issue.setMlManualReviewRequired(false);
            issue.setMlModeratedById(coordinator.getId());
            issue.setMlModeratedAt(Instant.now());
            issue.setMlModerationNote(note);
            WaterIssue saved = issueRepository.save(issue);
            saveEvent(saved, coordinator.getId(), saved.getStatus(), saved.getStatus(),
                    note != null ? "ML Review: Verified genuine (" + note + ")" : "ML Review: Verified genuine leak submission");
            if (automatedWorkflowService != null) {
                automatedWorkflowService.executeVerifiedPipeline(saved, coordinator.getId());
                saved = issueRepository.findById(saved.getId()).orElse(saved);
            }
            return toIssueResponse(saved);
        }

        if (!"CONFIRM_FAKE".equals(decision)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Decision must be APPROVE_GENUINE or CONFIRM_FAKE");
        }

        if ("CONFIRMED_FAKE".equals(issue.getMlModerationStatus())
                || (userWarningRepository != null && userWarningRepository.existsByIssueId(issueId))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This report has already been confirmed fake and counted against the reporter");
        }

        User reporter = userRepository.findById(issue.getReporterId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Reporter user not found"));

        int nextStrike = reporter.getViolationCount() + 1;
        String warningLevel = nextStrike == 1
                ? "FIRST_WARNING"
                : nextStrike == 2 ? "FINAL_WARNING" : "PERMANENT_BAN";
        String reason = note != null ? note : "Coordinator verified suspicious photo as non-leak / fake submission";

        issue.setMlModerationStatus("CONFIRMED_FAKE");
        issue.setMlManualReviewRequired(false);
        issue.setMlModeratedById(coordinator.getId());
        issue.setMlModeratedAt(Instant.now());
        issue.setMlModerationNote(reason);
        WaterIssue savedIssue = issueRepository.save(issue);

        reporter.setViolationCount(nextStrike);
        if (nextStrike >= 3) {
            reporter.setAccountStatus(AccountStatus.BANNED);
            reporter.setBannedAt(Instant.now());
            reporter.setStatusReason("Permanently banned after 3 verified fake image submissions (Issue #" + issueId + ").");
        }
        userRepository.save(reporter);

        if (userWarningRepository != null) {
            UserWarning warning = new UserWarning();
            warning.setUserId(reporter.getId());
            warning.setIssueId(issueId);
            warning.setIssuedById(coordinator.getId());
            warning.setStrikeNumber(nextStrike);
            warning.setWarningLevel(warningLevel);
            warning.setReason(reason);
            warning.setMlVerificationStatus(issue.getMlVerificationStatus());
            warning.setMlLeakProbability(issue.getMlLeakProbability());
            userWarningRepository.save(warning);
        }

        if (nextStrike == 1) {
            notificationService.notifyUser(reporter.getId(),
                    "First Warning (Strike 1/3): Issue #" + issueId + " was verified as a fake leakage submission. "
                            + "Reason: " + reason + ". Additional fake reports may lead to a permanent ban.",
                    "FAKE_WARNING_1", NotificationPriority.HIGH);
        } else if (nextStrike == 2) {
            notificationService.notifyUser(reporter.getId(),
                    "FINAL WARNING (Strike 2/3): Issue #" + issueId + " was verified as a fake leakage submission. "
                            + "Reason: " + reason + ". One more verified violation will permanently ban your account.",
                    "FAKE_WARNING_FINAL", NotificationPriority.URGENT);
        } else {
            notificationService.notifyUser(reporter.getId(),
                    "ACCOUNT BANNED (Strike " + nextStrike + "/3): Your account has been permanently banned following verified fake submission on Issue #"
                            + issueId + ".",
                    "ACCOUNT_BANNED", NotificationPriority.URGENT);
            userRepository.findByRole(Role.COORDINATOR).stream()
                    .filter(RegionScopeHelper::isPrimaryCoordinator)
                    .forEach(admin -> notificationService.notifyUser(
                            admin.getId(),
                            "Reporter " + reporter.getName() + " (" + reporter.getEmail()
                                    + ") permanently banned on Strike " + nextStrike + " (Issue #" + issueId + ").",
                            "USER_BANNED",
                            NotificationPriority.URGENT));
        }

        saveEvent(savedIssue, coordinator.getId(), savedIssue.getStatus(), savedIssue.getStatus(),
                "ML Review: Confirmed fake submission — Strike " + nextStrike + "/3 (" + warningLevel + ")");
        return toIssueResponse(savedIssue);
    }

    @Transactional(readOnly = true)
    public List<PendingVerificationResponse> listVerifications(String statusFilter, String coordinatorEmail) {
        User coordinator = getCoordinatorByEmail(coordinatorEmail);
        if (verificationRepository == null) {
            return List.of();
        }
        String normalizedStatus = (statusFilter == null || statusFilter.isBlank())
                ? "PENDING_VERIFICATION"
                : statusFilter.trim().toUpperCase();

        List<RepairVerificationSubmission> submissions = "ALL".equals(normalizedStatus)
                ? verificationRepository.findAll().stream()
                        .sorted(Comparator.comparing(RepairVerificationSubmission::getSubmittedAt).reversed())
                        .toList()
                : verificationRepository.findByVerificationStatusOrderBySubmittedAtDesc(normalizedStatus);

        return submissions.stream()
                .filter(sub -> RegionScopeHelper.matchesIssueRegion(coordinator, sub.getIssue()))
                .map(this::toPendingVerificationResponse)
                .toList();
    }

    @Transactional
    public IssueResponse approveVerification(Long issueId, String coordinatorEmail) {
        User coordinator = getCoordinatorByEmail(coordinatorEmail);
        ProfileCompletionHelper.assertComplete(coordinator);
        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));
        RegionScopeHelper.assertCanManageIssue(coordinator, issue);

        if (issue.getStatus() != IssueStatus.PENDING_VERIFICATION) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Only issues in PENDING_VERIFICATION status can be approved");
        }

        WorkOrder wo = workOrderRepository.findFirstByIssueIdOrderByCreatedAtDesc(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Work order not found"));
        if (wo.getStatus() != IssueStatus.PENDING_VERIFICATION) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Repair submission is not awaiting verification");
        }

        Instant now = Instant.now();
        if (verificationRepository != null) {
            RepairVerificationSubmission submission = verificationRepository
                    .findFirstByWorkOrderIdOrderBySubmissionNumberDesc(wo.getId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT,
                            "No repair verification submission found"));
            if (!"PENDING_VERIFICATION".equals(submission.getVerificationStatus())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "This repair submission has already been " + submission.getVerificationStatus().toLowerCase());
            }
            submission.setVerificationStatus("APPROVED");
            submission.setCoordinatorId(coordinator.getId());
            submission.setVerifiedAt(now);
            submission.setRejectionReason(null);
            verificationRepository.save(submission);
        }

        if (resolutionRepository != null) {
            resolutionRepository.findByWorkOrderId(wo.getId()).ifPresent(res -> {
                res.setVerificationStatus("APPROVED");
                res.setVerifiedByCoordinatorId(coordinator.getId());
                res.setVerifiedAt(now);
                res.setRejectionReason(null);
                resolutionRepository.save(res);
            });
        }

        wo.setStatus(IssueStatus.RESOLVED);
        workOrderRepository.save(wo);

        issue.setStatus(IssueStatus.RESOLVED);
        WaterIssue savedIssue = issueRepository.save(issue);

        saveEvent(savedIssue, coordinator.getId(), IssueStatus.PENDING_VERIFICATION, IssueStatus.RESOLVED,
                "Coordinator " + coordinator.getName() + " verified and approved repair work.");

        notificationService.notifyUser(
                savedIssue.getReporterId(),
                "Coordinator " + coordinator.getName() + " has verified and approved the repair for Issue #"
                        + savedIssue.getId() + ". The issue is now RESOLVED — you may submit your rating and feedback.",
                "REPAIR_APPROVED",
                NotificationPriority.HIGH
        );
        notificationService.notifyUser(
                wo.getTechnicianId(),
                "Repair verified and approved for Work Order #" + wo.getId() + " (Issue #" + savedIssue.getId()
                        + ") by Coordinator " + coordinator.getName() + ".",
                "VERIFICATION_APPROVED",
                NotificationPriority.NORMAL
        );

        return toIssueResponse(savedIssue);
    }

    @Transactional
    public IssueResponse rejectVerification(Long issueId, VerificationRejectRequest req, String coordinatorEmail) {
        User coordinator = getCoordinatorByEmail(coordinatorEmail);
        ProfileCompletionHelper.assertComplete(coordinator);
        if (req == null || req.reason() == null || req.reason().isBlank()) {
            throw new UnprocessableEntityException("Rejection reason is required");
        }
        String reason = req.reason().trim();

        WaterIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Issue not found"));
        RegionScopeHelper.assertCanManageIssue(coordinator, issue);

        if (issue.getStatus() != IssueStatus.PENDING_VERIFICATION) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Only issues in PENDING_VERIFICATION status can be rejected");
        }

        WorkOrder wo = workOrderRepository.findFirstByIssueIdOrderByCreatedAtDesc(issueId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Work order not found"));
        if (wo.getStatus() != IssueStatus.PENDING_VERIFICATION) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Repair submission is not awaiting verification");
        }

        Instant now = Instant.now();
        if (verificationRepository != null) {
            RepairVerificationSubmission submission = verificationRepository
                    .findFirstByWorkOrderIdOrderBySubmissionNumberDesc(wo.getId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT,
                            "No repair verification submission found"));
            if (!"PENDING_VERIFICATION".equals(submission.getVerificationStatus())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "This repair submission has already been " + submission.getVerificationStatus().toLowerCase());
            }
            submission.setVerificationStatus("REJECTED");
            submission.setCoordinatorId(coordinator.getId());
            submission.setVerifiedAt(now);
            submission.setRejectionReason(reason);
            verificationRepository.save(submission);
        }

        if (resolutionRepository != null) {
            resolutionRepository.findByWorkOrderId(wo.getId()).ifPresent(res -> {
                res.setVerificationStatus("REJECTED");
                res.setVerifiedByCoordinatorId(coordinator.getId());
                res.setVerifiedAt(now);
                res.setRejectionReason(reason);
                resolutionRepository.save(res);
            });
        }

        wo.setStatus(IssueStatus.REWORK_REQUIRED);
        workOrderRepository.save(wo);

        issue.setStatus(IssueStatus.REWORK_REQUIRED);
        WaterIssue savedIssue = issueRepository.save(issue);

        saveEvent(savedIssue, coordinator.getId(), IssueStatus.PENDING_VERIFICATION, IssueStatus.REWORK_REQUIRED,
                "Repair rejected by Coordinator " + coordinator.getName() + ": " + reason);

        // Notify ONLY the assigned technician — do NOT send completion notice to reporter
        notificationService.notifyUser(
                wo.getTechnicianId(),
                "Rework Required on Work Order #" + wo.getId() + " (Issue #" + savedIssue.getId()
                        + "): Rejected by Coordinator " + coordinator.getName() + " — Reason: " + reason
                        + ". Please fix and resubmit new before/after photos.",
                "REWORK_REQUIRED",
                NotificationPriority.URGENT
        );

        return toIssueResponse(savedIssue);
    }

    private PendingVerificationResponse toPendingVerificationResponse(RepairVerificationSubmission sub) {
        WaterIssue issue = sub.getIssue();
        WorkOrder wo = sub.getWorkOrder();
        User reporter = userRepository.findById(issue.getReporterId()).orElse(null);
        User tech = userRepository.findById(sub.getTechnicianId()).orElse(null);
        User coord = sub.getCoordinatorId() != null ? userRepository.findById(sub.getCoordinatorId()).orElse(null) : null;

        List<IssueResponse.VerificationHistoryItem> history = verificationRepository != null
                ? verificationRepository.findByIssueIdOrderBySubmissionNumberAsc(issue.getId()).stream()
                        .map(this::toVerificationHistoryItem)
                        .toList()
                : List.of();

        return new PendingVerificationResponse(
                sub.getId(),
                issue.getId(),
                wo.getId(),
                sub.getSubmissionNumber(),
                issue.getReporterId(),
                reporter != null ? reporter.getName() : "Reporter #" + issue.getReporterId(),
                reporter != null ? reporter.getEmail() : null,
                reporter != null ? reporter.getPhone() : null,
                issue.getCategory().name(),
                issue.getDescription(),
                issue.getAddress(),
                issue.getLandmark(),
                issue.getLatitude(),
                issue.getLongitude(),
                issue.getSeverity() != null ? issue.getSeverity().name() : null,
                issue.getPriority() != null ? issue.getPriority().name() : null,
                issue.getStatus().name(),
                sub.getTechnicianId(),
                tech != null ? tech.getName() : "Technician #" + sub.getTechnicianId(),
                tech != null ? tech.getEmail() : null,
                tech != null ? tech.getPhone() : null,
                sub.getBeforePhotoUrl(),
                sub.getAfterPhotoUrl(),
                sub.getRepairNotes(),
                sub.getSubmittedAt(),
                sub.getVerificationStatus(),
                sub.getCoordinatorId(),
                coord != null ? coord.getName() : null,
                sub.getVerifiedAt(),
                sub.getRejectionReason(),
                history
        );
    }

    private IssueResponse.VerificationHistoryItem toVerificationHistoryItem(RepairVerificationSubmission v) {
        String techName = userRepository.findById(v.getTechnicianId())
                .map(User::getName)
                .orElse("Technician #" + v.getTechnicianId());
        String coordName = v.getCoordinatorId() != null
                ? userRepository.findById(v.getCoordinatorId()).map(User::getName).orElse("Coordinator #" + v.getCoordinatorId())
                : null;
        return new IssueResponse.VerificationHistoryItem(
                v.getId(),
                v.getSubmissionNumber(),
                v.getTechnicianId(),
                techName,
                v.getBeforePhotoUrl(),
                v.getAfterPhotoUrl(),
                v.getRepairNotes(),
                v.getSubmittedAt(),
                v.getVerificationStatus(),
                v.getCoordinatorId(),
                coordName,
                v.getVerifiedAt(),
                v.getRejectionReason()
        );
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

    private User getCoordinatorByEmail(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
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
        return toIssueResponse(issue, Map.of());
    }

    private IssueResponse toIssueResponse(WaterIssue issue, Map<Long, User> userCache) {
        User reporter = userCache.get(issue.getReporterId());
        if (reporter == null && !userCache.containsKey(issue.getReporterId()) && issue.getReporterId() != null) {
            reporter = userRepository.findById(issue.getReporterId()).orElse(null);
        }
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
                List.of(),
                List.of(),
                null,
                null,
                null,
                List.of(),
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
