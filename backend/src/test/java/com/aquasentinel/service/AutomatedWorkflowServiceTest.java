package com.aquasentinel.service;

import com.aquasentinel.dto.AssignRequest;
import com.aquasentinel.dto.MlAnalysisResult;
import com.aquasentinel.dto.TriageRequest;
import com.aquasentinel.dto.WorkOrderResponse;
import com.aquasentinel.entity.*;
import com.aquasentinel.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AutomatedWorkflowServiceTest {

    @Mock private WaterIssueRepository issueRepository;
    @Mock private IssueEventRepository eventRepository;
    @Mock private WorkOrderRepository workOrderRepository;
    @Mock private UserRepository userRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private UserWarningRepository userWarningRepository;
    @Mock private LeakMlAnalyzer leakMlAnalyzer;

    private NotificationService notificationService;
    private CoordinatorService coordinatorService;
    private AutomatedWorkflowService automatedWorkflowService;

    @BeforeEach
    void setUp() {
        notificationService = new NotificationService(notificationRepository);
        coordinatorService = new CoordinatorService(
                issueRepository, eventRepository, workOrderRepository,
                userRepository, notificationService, leakMlAnalyzer, userWarningRepository
        );
        automatedWorkflowService = new AutomatedWorkflowService(
                issueRepository, eventRepository, workOrderRepository,
                userRepository, notificationService, coordinatorService, leakMlAnalyzer
        );
        coordinatorService.setAutomatedWorkflowService(automatedWorkflowService);
    }

    private User userWith(Long id, Role role, String name, String address, BigDecimal lat, BigDecimal lng, boolean primary) {
        User u = new User() {
            @Override public Long getId() { return id; }
        };
        u.setName(name);
        u.setEmail("user" + id + "@test.local");
        u.setRole(role);
        u.setPrimaryCoordinator(primary);
        u.setAccountStatus(AccountStatus.ACTIVE);
        u.setPhone("9876543210");
        u.setBaseAddress(address);
        u.setBaseLat(lat);
        u.setBaseLng(lng);
        return u;
    }

    private WaterIssue issueAt(Long id, String address, String landmark, BigDecimal lat, BigDecimal lng) {
        WaterIssue wi = new WaterIssue() {
            @Override public Long getId() { return id; }
        };
        wi.setReporterId(1L);
        wi.setCategory(IssueCategory.PIPE_BURST);
        wi.setDescription("Major pipe leak");
        wi.setAddress(address);
        wi.setLandmark(landmark);
        wi.setLatitude(lat);
        wi.setLongitude(lng);
        wi.setSeverity(Priority.HIGH);
        wi.setStatus(IssueStatus.OPEN);
        wi.setObservedAt(Instant.now().minusSeconds(600));
        ReflectionTestUtils.setField(wi, "createdAt", Instant.now().minusSeconds(600));
        return wi;
    }

    @Test
    void positiveMlUpload_automaticallyTriagesAndAssignsBestTechnicianByLocationAndWorkload() {
        WaterIssue issue = issueAt(50L, "Poranki Main Rd, Vijayawada", "Poranki",
                new BigDecimal("16.479000"), new BigDecimal("80.715000"));
        issue.setMlVerificationStatus("POSITIVE");
        issue.setMlLeakProbability(0.91);

        User coord = userWith(90L, Role.COORDINATOR, "Primary Coord", "Vijayawada", null, null, true);
        // Closest & zero workload
        User bestTech = userWith(21L, Role.TECHNICIAN, "Lalith", "Poranki, Vijayawada",
                new BigDecimal("16.480000"), new BigDecimal("80.716000"), false);
        // Farther & heavy workload
        User busyTech = userWith(22L, Role.TECHNICIAN, "Busy Tech", "Gannavaram, Vijayawada",
                new BigDecimal("16.540000"), new BigDecimal("80.800000"), false);
        // Blocked tech right next door -> excluded
        User blockedTech = userWith(23L, Role.TECHNICIAN, "Blocked Tech", "Poranki",
                new BigDecimal("16.479100"), new BigDecimal("80.715100"), false);
        blockedTech.setAssignmentBlocked(true);

        when(issueRepository.findById(50L)).thenReturn(Optional.of(issue));
        when(issueRepository.findDuplicateBoundingBoxCandidates(any(), eq(50L), anyList(), any(), any(), any(), any()))
                .thenReturn(List.of());
        when(userRepository.findByRole(Role.COORDINATOR)).thenReturn(List.of(coord));
        when(userRepository.findByRole(Role.TECHNICIAN)).thenReturn(List.of(blockedTech, busyTech, bestTech));
        when(workOrderRepository.existsByIssueIdAndStatusIn(eq(50L), anyList())).thenReturn(false);
        when(workOrderRepository.countByTechnicianIdAndStatusIn(eq(21L), anyList())).thenReturn(0L);
        when(workOrderRepository.countByTechnicianIdAndStatusIn(eq(22L), anyList())).thenReturn(3L);
        when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));
        when(workOrderRepository.save(any(WorkOrder.class))).thenAnswer(inv -> {
            WorkOrder wo = inv.getArgument(0);
            ReflectionTestUtils.setField(wo, "id", 88L);
            return wo;
        });

        MlAnalysisResult ml = new MlAnalysisResult("POSITIVE", 0.91, false,
                "aquasentinel-mobilenetv3-binary-v2", false, "Binary model", "1.0,0.0");

        automatedWorkflowService.processSubmissionAfterMl(issue, ml, 1L);

        assertEquals(IssueStatus.ASSIGNED, issue.getStatus());
        assertEquals(Priority.HIGH, issue.getPriority());
        assertTrue(issue.isAiAutoAssigned());
        assertFalse(issue.isAiEscalated());
        assertTrue(issue.getAiWorkflowSummary().contains("Lalith"));

        ArgumentCaptor<WorkOrder> woCaptor = ArgumentCaptor.forClass(WorkOrder.class);
        verify(workOrderRepository).save(woCaptor.capture());
        assertEquals(21L, woCaptor.getValue().getTechnicianId());

        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository, atLeastOnce()).save(notifCaptor.capture());
        assertTrue(notifCaptor.getAllValues().stream()
                .anyMatch(n -> "AUTO_ASSIGNED".equals(n.getType()) && n.getUserId().equals(21L)));
    }

    @Test
    void positiveMlUpload_whenNoTechnicianAvailable_escalatesToCoordinatorAndPrimaryAdmin() {
        WaterIssue issue = issueAt(51L, "Poranki Main Rd", "Poranki",
                new BigDecimal("16.479000"), new BigDecimal("80.715000"));
        issue.setMlVerificationStatus("POSITIVE");
        issue.setMlLeakProbability(0.85);

        User primary = userWith(90L, Role.COORDINATOR, "Primary Admin", "Vijayawada", null, null, true);
        User subCoord = userWith(91L, Role.COORDINATOR, "NTR Sub", "Poranki", null, null, false);
        subCoord.setAssignedDistrict("Poranki, Vijayawada");

        User maxedTech = userWith(21L, Role.TECHNICIAN, "Overloaded Tech", "Poranki",
                new BigDecimal("16.480000"), new BigDecimal("80.716000"), false);

        when(issueRepository.findById(51L)).thenReturn(Optional.of(issue));
        when(issueRepository.findDuplicateBoundingBoxCandidates(any(), eq(51L), anyList(), any(), any(), any(), any()))
                .thenReturn(List.of());
        when(userRepository.findByRole(Role.COORDINATOR)).thenReturn(List.of(primary, subCoord));
        when(userRepository.findByRole(Role.TECHNICIAN)).thenReturn(List.of(maxedTech));
        when(workOrderRepository.existsByIssueIdAndStatusIn(eq(51L), anyList())).thenReturn(false);
        when(workOrderRepository.countByTechnicianIdAndStatusIn(eq(21L), anyList())).thenReturn(5L);
        when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));

        MlAnalysisResult ml = new MlAnalysisResult("POSITIVE", 0.85, false,
                "aquasentinel-mobilenetv3-binary-v2", false, "Binary model", "1.0,0.0");

        automatedWorkflowService.processSubmissionAfterMl(issue, ml, 1L);

        assertEquals(IssueStatus.TRIAGED, issue.getStatus());
        assertFalse(issue.isAiAutoAssigned());
        assertTrue(issue.isAiEscalated());
        verify(workOrderRepository, never()).save(any());

        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository, atLeastOnce()).save(notifCaptor.capture());
        assertTrue(notifCaptor.getAllValues().stream()
                .anyMatch(n -> "ESCALATION".equals(n.getType()) && n.getUserId().equals(90L)));
        assertTrue(notifCaptor.getAllValues().stream()
                .anyMatch(n -> "ESCALATION".equals(n.getType()) && n.getUserId().equals(91L)));
    }

    @Test
    void suspectedFakeImage_isHeldForCoordinatorVerification_andSupervisorCanOverrideAndReassign() {
        WaterIssue issue = issueAt(52L, "Poranki Main Rd", "Poranki",
                new BigDecimal("16.479000"), new BigDecimal("80.715000"));
        User primary = userWith(90L, Role.COORDINATOR, "Primary Coord", "Vijayawada", null, null, true);

        when(userRepository.findByRole(Role.COORDINATOR)).thenReturn(List.of(primary));
        when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));

        MlAnalysisResult fakeFlag = new MlAnalysisResult("NEGATIVE", 0.14, true,
                "aquasentinel-mobilenetv3-binary-v2", false, "Binary model", "0.2,0.8");

        automatedWorkflowService.processSubmissionAfterMl(issue, fakeFlag, 1L);

        // Must stay OPEN and NOT trigger dispatch or ban automatically
        assertEquals(IssueStatus.OPEN, issue.getStatus());
        assertFalse(issue.isAiAutoAssigned());
        verify(workOrderRepository, never()).save(any());

        // Supervisor can override priority & reassign technician cleanly even after assignment
        User reporter = userWith(1L, Role.REPORTER, "Citizen Reporter", "Poranki", null, null, false);
        User techNew = userWith(30L, Role.TECHNICIAN, "Replacement Tech", "Poranki",
                new BigDecimal("16.479000"), new BigDecimal("80.715000"), false);
        WorkOrder existingWo = new WorkOrder();
        ReflectionTestUtils.setField(existingWo, "id", 77L);
        existingWo.setIssue(issue);
        existingWo.setTechnicianId(21L);
        existingWo.setStatus(IssueStatus.ASSIGNED);
        issue.setStatus(IssueStatus.ASSIGNED);

        when(userRepository.findByEmail("primary@test.local")).thenReturn(Optional.of(primary));
        when(issueRepository.findById(52L)).thenReturn(Optional.of(issue));
        when(workOrderRepository.findFirstByIssueIdOrderByCreatedAtDesc(52L)).thenReturn(Optional.of(existingWo));
        when(userRepository.findById(1L)).thenReturn(Optional.of(reporter));
        when(userRepository.findById(30L)).thenReturn(Optional.of(techNew));
        when(workOrderRepository.save(any(WorkOrder.class))).thenAnswer(inv -> inv.getArgument(0));

        TriageRequest overrideReq = new TriageRequest();
        overrideReq.setPriority(Priority.CRITICAL);
        overrideReq.setNote("Hospital pipeline adjacent");
        var overridden = coordinatorService.overridePriority(52L, overrideReq, "primary@test.local");
        assertEquals("CRITICAL", overridden.priority());

        AssignRequest reassignReq = new AssignRequest();
        reassignReq.setTechnicianId(30L);
        reassignReq.setDueAt(Instant.now().plus(4, ChronoUnit.HOURS));
        WorkOrderResponse reassigned = coordinatorService.reassignTechnician(52L, reassignReq, "primary@test.local");
        assertEquals(30L, reassigned.technicianId());
        assertEquals("ASSIGNED", reassigned.status());
    }

    @Test
    void fiveAreaTechnicians_assignsNewComplaintToLeastPendingTechnician() {
        ReflectionTestUtils.setField(automatedWorkflowService, "maxTechnicianWorkload", 25);

        WaterIssue issue = issueAt(53L, "Poranki Main Rd", "Poranki",
                new BigDecimal("16.479000"), new BigDecimal("80.715000"));
        User primary = userWith(90L, Role.COORDINATOR, "Primary Coord", "Vijayawada", null, null, true);

        // 5 technicians in the same area: 10 complaints each, completed 5, 3, 2, 1, 1 -> pending 5, 7, 8, 9, 9
        User tech1 = userWith(31L, Role.TECHNICIAN, "Tech 1", "Poranki",
                new BigDecimal("16.485000"), new BigDecimal("80.720000"), false);
        User tech2 = userWith(32L, Role.TECHNICIAN, "Tech 2", "Poranki",
                new BigDecimal("16.480000"), new BigDecimal("80.715000"), false);
        User tech3 = userWith(33L, Role.TECHNICIAN, "Tech 3", "Poranki",
                new BigDecimal("16.479500"), new BigDecimal("80.715200"), false);
        User tech4 = userWith(34L, Role.TECHNICIAN, "Tech 4", "Poranki",
                new BigDecimal("16.479100"), new BigDecimal("80.715000"), false);
        User tech5 = userWith(35L, Role.TECHNICIAN, "Tech 5", "Poranki",
                new BigDecimal("16.479000"), new BigDecimal("80.715000"), false);

        when(issueRepository.findById(53L)).thenReturn(Optional.of(issue));
        when(issueRepository.findDuplicateBoundingBoxCandidates(any(), eq(53L), anyList(), any(), any(), any(), any()))
                .thenReturn(List.of());
        when(userRepository.findByRole(Role.COORDINATOR)).thenReturn(List.of(primary));
        when(userRepository.findByRole(Role.TECHNICIAN)).thenReturn(List.of(tech5, tech4, tech3, tech2, tech1));
        when(workOrderRepository.existsByIssueIdAndStatusIn(eq(53L), anyList())).thenReturn(false);

        when(workOrderRepository.countByTechnicianIdAndStatusIn(eq(31L), anyList())).thenReturn(5L);
        when(workOrderRepository.countByTechnicianIdAndStatusIn(eq(32L), anyList())).thenReturn(7L);
        when(workOrderRepository.countByTechnicianIdAndStatusIn(eq(33L), anyList())).thenReturn(8L);
        when(workOrderRepository.countByTechnicianIdAndStatusIn(eq(34L), anyList())).thenReturn(9L);
        when(workOrderRepository.countByTechnicianIdAndStatusIn(eq(35L), anyList())).thenReturn(9L);

        when(workOrderRepository.countByTechnicianIdAndStatus(31L, IssueStatus.RESOLVED)).thenReturn(5L);
        when(workOrderRepository.countByTechnicianIdAndStatus(32L, IssueStatus.RESOLVED)).thenReturn(3L);
        when(workOrderRepository.countByTechnicianIdAndStatus(33L, IssueStatus.RESOLVED)).thenReturn(2L);
        when(workOrderRepository.countByTechnicianIdAndStatus(34L, IssueStatus.RESOLVED)).thenReturn(1L);
        when(workOrderRepository.countByTechnicianIdAndStatus(35L, IssueStatus.RESOLVED)).thenReturn(1L);

        when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));
        when(workOrderRepository.save(any(WorkOrder.class))).thenAnswer(inv -> {
            WorkOrder wo = inv.getArgument(0);
            ReflectionTestUtils.setField(wo, "id", 100L);
            return wo;
        });

        MlAnalysisResult ml = new MlAnalysisResult("POSITIVE", 0.90, false,
                "aquasentinel-mobilenetv3-binary-v2", false, "Binary model", "1.0,0.0");

        automatedWorkflowService.processSubmissionAfterMl(issue, ml, 1L);

        assertEquals(IssueStatus.ASSIGNED, issue.getStatus());
        assertTrue(issue.isAiAutoAssigned());

        ArgumentCaptor<WorkOrder> woCaptor = ArgumentCaptor.forClass(WorkOrder.class);
        verify(workOrderRepository).save(woCaptor.capture());
        assertEquals(31L, woCaptor.getValue().getTechnicianId());
    }
}
