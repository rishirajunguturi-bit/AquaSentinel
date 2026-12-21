package com.aquasentinel.service;

import com.aquasentinel.dto.DuplicateCandidateResponse;
import com.aquasentinel.dto.IssueResponse;
import com.aquasentinel.dto.MlAnalysisResult;
import com.aquasentinel.entity.*;
import com.aquasentinel.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Automated ML + rule-based orchestration engine for leak verification,
 * duplicate detection, severity classification, technician selection, and escalation.
 */
@Service
public class AutomatedWorkflowService {

    static final List<IssueStatus> ACTIVE_WORKLOAD_STATUSES = List.of(
            IssueStatus.ASSIGNED,
            IssueStatus.ACCEPTED,
            IssueStatus.INSPECTING,
            IssueStatus.IN_PROGRESS,
            IssueStatus.PENDING_VERIFICATION,
            IssueStatus.REWORK_REQUIRED
    );

    private static final Set<String> STOP_TOKENS = Set.of(
            "india", "andhra pradesh", "telangana", "karnataka", "tamil nadu", "kerala", "maharashtra",
            "district", "mandal", "rural", "urban", "municipal", "municipality", "road", "street", "main"
    );

    private final WaterIssueRepository issueRepository;
    private final IssueEventRepository eventRepository;
    private final WorkOrderRepository workOrderRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final CoordinatorService coordinatorService;
    private final LeakMlAnalyzer leakMlAnalyzer;

    @Value("${app.automation.enabled:true}")
    private boolean automationEnabled = true;

    @Value("${app.automation.max-technician-workload:5}")
    private int maxTechnicianWorkload = 5;

    @Value("${app.automation.max-dispatch-distance-km:35.0}")
    private double maxDispatchDistanceKm = 35.0;

    public AutomatedWorkflowService(
            WaterIssueRepository issueRepository,
            IssueEventRepository eventRepository,
            WorkOrderRepository workOrderRepository,
            UserRepository userRepository,
            NotificationService notificationService,
            CoordinatorService coordinatorService,
            @Autowired(required = false) LeakMlAnalyzer leakMlAnalyzer) {
        this.issueRepository = issueRepository;
        this.eventRepository = eventRepository;
        this.workOrderRepository = workOrderRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
        this.coordinatorService = coordinatorService;
        this.leakMlAnalyzer = leakMlAnalyzer;
    }

    /**
     * Runs the complete automation pipeline immediately after an uploaded photo is analyzed by ONNX.
     */
    @Transactional
    public void processSubmissionAfterMl(WaterIssue issue, MlAnalysisResult ml, Long actorId) {
        if (!automationEnabled || issue == null || ml == null) {
            return;
        }

        // Suspected fake or uncertain images are held strictly for coordinator review (never auto-dispatched or auto-banned)
        if (ml.manualReviewRequired() || !"POSITIVE".equals(ml.verificationStatus())) {
            issue.setAiAutoAssigned(false);
            issue.setAiEscalated(false);
            issue.setAiWorkflowSummary(
                    "Held for coordinator verification: ML flagged image as " + ml.verificationStatus()
                            + " (" + Math.round(ml.positiveProbability() * 100) + "% confidence)."
            );
            issueRepository.save(issue);
            notifySupervisors(
                    issue,
                    "Issue #" + issue.getId() + " photo flagged as " + ml.verificationStatus()
                            + " (" + Math.round(ml.positiveProbability() * 100)
                            + "%) — verify genuine or confirm fake before counting a strike.",
                    "ML_REVIEW",
                    "NEGATIVE".equals(ml.verificationStatus()) ? NotificationPriority.URGENT : NotificationPriority.HIGH
            );
            return;
        }

        executeVerifiedPipeline(issue, actorId);
    }

    /**
     * Runs duplicate check -> auto-severity triage -> best technician selection & dispatch (or escalation)
     * for an ML-verified or supervisor-approved genuine leakage issue.
     */
    @Transactional
    public void executeVerifiedPipeline(WaterIssue issue, Long actorId) {
        if (issue == null || "CONFIRMED_FAKE".equals(issue.getMlModerationStatus())) {
            return;
        }
        if (issue.getStatus() == IssueStatus.RESOLVED || issue.getStatus() == IssueStatus.DUPLICATE) {
            return;
        }

        // 1. Duplicate Detection Check (30m GPS + 150m ONNX visual embedding similarity)
        List<DuplicateCandidateResponse> dupes = List.of();
        if (coordinatorService != null) {
            try {
                dupes = coordinatorService.getDuplicateCandidates(issue.getId());
            } catch (Exception ignored) {
                dupes = List.of();
            }
        }
        if (!dupes.isEmpty()) {
            DuplicateCandidateResponse top = dupes.get(0);
            notifySupervisors(
                    issue,
                    String.format("Duplicate candidate flagged: Issue #%d matches #%d (%s). Supervisor can merge if redundant.",
                            issue.getId(), top.id(), top.matchReason()),
                    "DUPLICATE_ALERT",
                    NotificationPriority.HIGH
            );
        }

        // 2. Automatic Rule-Based Severity / Priority Classification (combining ML + category + severity + age)
        IssueResponse.SuggestedPriorityItem suggestion = TriageSuggestionHelper.suggestPriority(issue, leakMlAnalyzer);
        Priority priority = Priority.valueOf(suggestion.priority());
        IssueStatus beforeTriage = issue.getStatus();
        if (beforeTriage == IssueStatus.OPEN || beforeTriage == IssueStatus.REOPENED || issue.getPriority() == null) {
            issue.setPriority(priority);
            if (beforeTriage == IssueStatus.OPEN || beforeTriage == IssueStatus.REOPENED) {
                issue.setStatus(IssueStatus.TRIAGED);
            }
            issue = issueRepository.save(issue);
            saveEvent(issue, actorId, beforeTriage, issue.getStatus(),
                    "Auto-triaged as " + priority + " (" + suggestion.summary() + ")");
            notificationService.notifyUser(issue.getReporterId(),
                    "Issue #" + issue.getId() + " verified by ML and auto-triaged (priority: " + priority + ").");
        }

        if (issue.getStatus() != IssueStatus.TRIAGED || workOrderRepository.existsByIssueIdAndStatusIn(issue.getId(), ACTIVE_WORKLOAD_STATUSES)) {
            return;
        }

        // 3. Automated Technician Selection based on Location, Availability, Workload & Priority
        Optional<ScoredTechnician> bestMatch = findBestTechnician(issue, priority);
        if (bestMatch.isPresent()) {
            ScoredTechnician selected = bestMatch.get();
            User tech = selected.technician();
            Long supervisorId = resolveSupervisorId(issue).orElse(actorId != null ? actorId : tech.getId());
            int slaHours = computeSlaHours(priority);
            Instant dueAt = Instant.now().plus(slaHours, ChronoUnit.HOURS);

            issue.setStatus(IssueStatus.ASSIGNED);
            issue.setAiAutoAssigned(true);
            issue.setAiEscalated(false);
            issue.setAiWorkflowSummary(String.format(
                    "Auto-assigned to %s (Fewest pending: %d · %d completed · %s · Score %d/100 · Due %dh)",
                    tech.getName(),
                    selected.activeWorkload(),
                    selected.completedCount(),
                    selected.distanceLabel(),
                    selected.score(),
                    slaHours
            ));
            WaterIssue savedIssue = issueRepository.save(issue);

            WorkOrder wo = new WorkOrder();
            wo.setIssue(savedIssue);
            wo.setTechnicianId(tech.getId());
            wo.setAssignedBy(supervisorId);
            wo.setDueAt(dueAt);
            wo.setStatus(IssueStatus.ASSIGNED);
            WorkOrder savedWo = workOrderRepository.save(wo);

            saveEvent(savedIssue, supervisorId, IssueStatus.TRIAGED, IssueStatus.ASSIGNED,
                    savedIssue.getAiWorkflowSummary());

            NotificationPriority techAlertPriority =
                    (priority == Priority.CRITICAL || priority == Priority.HIGH)
                            ? NotificationPriority.URGENT
                            : NotificationPriority.HIGH;
            notificationService.notifyUser(
                    tech.getId(),
                    String.format("Auto-Assigned %s Work Order #%d for Issue #%d (%s) at %s. Due within %dh.",
                            priority, savedWo.getId(), savedIssue.getId(),
                            savedIssue.getCategory().name(),
                            savedIssue.getLandmark() != null ? savedIssue.getLandmark() : savedIssue.getAddress(),
                            slaHours),
                    "AUTO_ASSIGNED",
                    techAlertPriority
            );
            notificationService.notifyUser(
                    savedIssue.getReporterId(),
                    "Your report Issue #" + savedIssue.getId() + " was verified and automatically assigned to "
                            + tech.getName() + " (" + priority + " priority)."
            );
            notifySupervisors(
                    savedIssue,
                    String.format("Auto-dispatch complete: Issue #%d (%s) assigned to %s (%s, %d active jobs).",
                            savedIssue.getId(), priority, tech.getName(), selected.distanceLabel(), selected.activeWorkload()),
                    "AUTO_DISPATCH_INFO",
                    NotificationPriority.NORMAL
            );
        } else {
            // 4. Escalate cleanly when no eligible technician is available in region/capacity
            issue.setAiAutoAssigned(false);
            issue.setAiEscalated(true);
            issue.setAiWorkflowSummary(
                    "Escalated to Coordinator & Primary Admin: No active, unblocked technician available within region/capacity."
            );
            WaterIssue savedIssue = issueRepository.save(issue);
            saveEvent(savedIssue, actorId, IssueStatus.TRIAGED, IssueStatus.TRIAGED,
                    savedIssue.getAiWorkflowSummary());

            notifySupervisors(
                    savedIssue,
                    String.format("ESCALATION: Issue #%d (%s priority at %s) requires manual technician assignment — no available technician in region/capacity.",
                            savedIssue.getId(), priority, savedIssue.getAddress()),
                    "ESCALATION",
                    NotificationPriority.URGENT
            );
            notificationService.notifyUser(
                    savedIssue.getReporterId(),
                    "Issue #" + savedIssue.getId() + " (" + priority
                            + " priority) has been escalated to a supervisor coordinator for priority dispatch."
            );
        }
    }

    private Optional<ScoredTechnician> findBestTechnician(WaterIssue issue, Priority priority) {
        List<User> technicians = userRepository.findByRole(Role.TECHNICIAN);
        List<String> issueTokens = extractAreaTokens(issue);
        double issueLat = issue.getLatitude().doubleValue();
        double issueLng = issue.getLongitude().doubleValue();

        List<ScoredTechnician> candidates = new ArrayList<>();
        for (User tech : technicians) {
            if (tech.getAccountStatus() != AccountStatus.ACTIVE) continue;
            if (tech.isAssignmentBlocked()) continue;
            if (!ProfileCompletionHelper.isComplete(tech)) continue;

            long activeWorkload = workOrderRepository.countByTechnicianIdAndStatusIn(
                    tech.getId(), ACTIVE_WORKLOAD_STATUSES);
            if (activeWorkload >= maxTechnicianWorkload) {
                continue;
            }

            Double distanceKm = null;
            if (tech.getBaseLat() != null && tech.getBaseLng() != null) {
                distanceKm = haversineKm(issueLat, issueLng,
                        tech.getBaseLat().doubleValue(), tech.getBaseLng().doubleValue());
            }

            String techAddr = tech.getBaseAddress() != null ? tech.getBaseAddress().toLowerCase() : "";
            boolean tokenMatch = !issueTokens.isEmpty() && issueTokens.stream().anyMatch(techAddr::contains);
            boolean withinRadius = distanceKm != null && distanceKm <= maxDispatchDistanceKm;

            if (!tokenMatch && !withinRadius) {
                continue;
            }

            int locationScore;
            if (distanceKm != null) {
                if (distanceKm <= 3.0) locationScore = 50;
                else if (distanceKm <= 8.0) locationScore = 42;
                else if (distanceKm <= 15.0) locationScore = 32;
                else if (distanceKm <= maxDispatchDistanceKm) locationScore = 22;
                else locationScore = 10;
                if (tokenMatch) locationScore = Math.min(55, locationScore + 8);
            } else {
                locationScore = tokenMatch ? 42 : 0;
            }

            int workloadScore = Math.max(0, 30 - (int) Math.min(30, activeWorkload * 3));
            int priorityBonus = (priority == Priority.CRITICAL || priority == Priority.HIGH)
                    ? (activeWorkload == 0 ? 15 : Math.max(0, 10 - (int) activeWorkload * 2))
                    : 8;

            long completedCount = workOrderRepository.countByTechnicianIdAndStatus(
                    tech.getId(), IssueStatus.RESOLVED);

            int totalScore = Math.min(100, locationScore + workloadScore + priorityBonus);
            String distLabel = distanceKm != null
                    ? String.format("%.1f km away", distanceKm)
                    : "local landmark match";

            candidates.add(new ScoredTechnician(tech, totalScore, activeWorkload, completedCount,
                    distanceKm != null ? distanceKm : Double.MAX_VALUE, distLabel));
        }

        // Fair area dispatch: assign to the eligible area technician with the fewest pending jobs first,
        // breaking ties by highest completed jobs, composite suitability score, and closest distance.
        return candidates.stream()
                .min(Comparator.comparingLong(ScoredTechnician::activeWorkload)
                        .thenComparing(Comparator.comparingLong(ScoredTechnician::completedCount).reversed())
                        .thenComparing(Comparator.comparingInt(ScoredTechnician::score).reversed())
                        .thenComparingDouble(ScoredTechnician::distanceKm));
    }

    private void notifySupervisors(WaterIssue issue, String message, String type, NotificationPriority priority) {
        List<User> coordinators = userRepository.findByRole(Role.COORDINATOR).stream()
                .filter(u -> u.getAccountStatus() == AccountStatus.ACTIVE)
                .toList();

        List<User> regionalMatches = coordinators.stream()
                .filter(c -> !c.isPrimaryCoordinator() && RegionScopeHelper.matchesIssueRegion(c, issue))
                .toList();

        List<User> targets = new ArrayList<>(regionalMatches);
        // Always include Primary Admin on urgent/escalation alerts OR whenever no regional sub-coordinator matches
        if (targets.isEmpty() || priority == NotificationPriority.URGENT || "ESCALATION".equals(type)) {
            coordinators.stream()
                    .filter(User::isPrimaryCoordinator)
                    .filter(admin -> targets.stream().noneMatch(t -> Objects.equals(t.getId(), admin.getId())))
                    .forEach(targets::add);
        }

        for (User target : targets) {
            notificationService.notifyUser(target.getId(), message, type, priority);
        }
    }

    private Optional<Long> resolveSupervisorId(WaterIssue issue) {
        List<User> coordinators = userRepository.findByRole(Role.COORDINATOR).stream()
                .filter(u -> u.getAccountStatus() == AccountStatus.ACTIVE)
                .toList();
        return coordinators.stream()
                .filter(c -> !c.isPrimaryCoordinator() && RegionScopeHelper.matchesIssueRegion(c, issue))
                .map(User::getId)
                .findFirst()
                .or(() -> coordinators.stream()
                        .filter(User::isPrimaryCoordinator)
                        .map(User::getId)
                        .findFirst());
    }

    private int computeSlaHours(Priority priority) {
        if (priority == null) return 24;
        return switch (priority) {
            case CRITICAL -> 4;
            case HIGH -> 12;
            case MEDIUM -> 24;
            case LOW -> 48;
        };
    }

    private List<String> extractAreaTokens(WaterIssue issue) {
        List<String> tokens = new ArrayList<>();
        if (issue.getLandmark() != null) addCleanToken(issue.getLandmark(), tokens);
        if (issue.getAddress() != null) {
            for (String part : issue.getAddress().split(",")) {
                addCleanToken(part, tokens);
            }
        }
        return tokens;
    }

    private void addCleanToken(String raw, List<String> tokens) {
        String cleaned = raw.toLowerCase(Locale.ROOT)
                .replaceAll("\\b(mandal|district|rural|urban|municipal|municipality)\\b", "")
                .replaceAll("[^\\p{L}\\p{N}\\s]", " ")
                .replaceAll("\\s+", " ")
                .trim();
        if (cleaned.length() >= 3 && !cleaned.matches("\\d+") && !STOP_TOKENS.contains(cleaned)) {
            tokens.add(cleaned);
        }
    }

    private double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        double r = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    private void saveEvent(WaterIssue issue, Long actorId, IssueStatus oldStatus, IssueStatus newStatus, String note) {
        IssueEvent event = new IssueEvent();
        event.setIssue(issue);
        event.setActorId(actorId != null ? actorId : issue.getReporterId());
        event.setOldStatus(oldStatus);
        event.setNewStatus(newStatus);
        event.setNote(note);
        eventRepository.save(event);
    }

    private record ScoredTechnician(
            User technician,
            int score,
            long activeWorkload,
            long completedCount,
            double distanceKm,
            String distanceLabel
    ) {}
}
