package com.aquasentinel.service;

import com.aquasentinel.dto.*;
import com.aquasentinel.entity.*;
import com.aquasentinel.repository.*;
import com.aquasentinel.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminRbacAndStrikesTest {

    @Mock private UserRepository userRepository;
    @Mock private CoordinatorInvitationRepository invitationRepository;
    @Mock private UserWarningRepository warningRepository;
    @Mock private WorkOrderRepository workOrderRepository;
    @Mock private WaterIssueRepository issueRepository;
    @Mock private IssueEventRepository eventRepository;
    @Mock private NotificationRepository notificationRepository;

    private PasswordEncoder passwordEncoder;
    private JwtService jwtService;
    private NotificationService notificationService;
    private CoordinatorInvitationService invitationService;
    private AdminService adminService;
    private CoordinatorService coordinatorService;
    private AnalyticsService analyticsService;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        jwtService = new JwtService("test-jwt-secret-must-be-at-least-32-chars", 86400000L);
        notificationService = new NotificationService(notificationRepository);
        invitationService = new CoordinatorInvitationService(
                invitationRepository, userRepository, passwordEncoder, jwtService, notificationService);
        adminService = new AdminService(
                userRepository, warningRepository, workOrderRepository,
                issueRepository, notificationRepository, passwordEncoder, notificationService);
        coordinatorService = new CoordinatorService(
                issueRepository, eventRepository, workOrderRepository,
                userRepository, notificationService, null, warningRepository);
        analyticsService = new AnalyticsService(issueRepository, eventRepository, userRepository);
    }

    private User userWith(Long id, String email, Role role, boolean primary, String state, String district) {
        User u = new User() {
            @Override public Long getId() { return id; }
        };
        u.setName(role.name() + " " + id);
        u.setEmail(email);
        u.setPasswordHash("hashed");
        u.setRole(role);
        u.setPrimaryCoordinator(primary);
        u.setAssignedState(state);
        u.setAssignedDistrict(district);
        u.setPhone("9876543210");
        u.setBaseAddress(district != null ? district + ", " + state : "Vijayawada, Andhra Pradesh");
        u.setAccountStatus(AccountStatus.ACTIVE);
        u.setViolationCount(0);
        return u;
    }

    private WaterIssue issueWith(Long id, Long reporterId, String address, String landmark) {
        WaterIssue wi = new WaterIssue() {
            @Override public Long getId() { return id; }
        };
        wi.setReporterId(reporterId);
        wi.setCategory(IssueCategory.PIPE_BURST);
        wi.setDescription("Water leak");
        wi.setLatitude(new BigDecimal("16.306700"));
        wi.setLongitude(new BigDecimal("80.436500"));
        wi.setAddress(address);
        wi.setLandmark(landmark);
        wi.setStatus(IssueStatus.OPEN);
        wi.setObservedAt(Instant.now().minusSeconds(600));
        ReflectionTestUtils.setField(wi, "createdAt", Instant.now().minusSeconds(600));
        return wi;
    }

    @Test
    void invitationIsSingleUseAndCreatesRegionalSubCoordinator() {
        User primary = userWith(1L, "primary@test.local", Role.COORDINATOR, true, null, null);
        when(userRepository.findByEmail("primary@test.local")).thenReturn(Optional.of(primary));
        when(userRepository.existsByEmail("sub.guntur@test.local")).thenReturn(false);

        final CoordinatorInvitation[] storedInv = new CoordinatorInvitation[1];
        when(invitationRepository.save(any(CoordinatorInvitation.class))).thenAnswer(inv -> {
            CoordinatorInvitation ci = inv.getArgument(0);
            ReflectionTestUtils.setField(ci, "id", 10L);
            storedInv[0] = ci;
            return ci;
        });

        CoordinatorInvitationResponse created = invitationService.createInvite(
                new InviteSubCoordinatorRequest("sub.guntur@test.local", "Guntur Sub", "Andhra Pradesh", "Guntur", 24),
                "primary@test.local"
        );
        assertNotNull(created.inviteToken());
        assertEquals("PENDING", created.status());
        assertNotEquals(created.inviteToken(), storedInv[0].getTokenHash());

        when(invitationRepository.findByTokenHash(CoordinatorInvitationService.sha256Hex(created.inviteToken())))
                .thenReturn(Optional.of(storedInv[0]));
        Map<String, Object> validMeta = invitationService.validatePublicToken(created.inviteToken());
        assertEquals(true, validMeta.get("valid"));
        assertEquals("Guntur", validMeta.get("assignedDistrict"));

        AtomicLong idSeq = new AtomicLong(50L);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User saved = inv.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", idSeq.getAndIncrement());
            return saved;
        });

        AuthResponse auth = invitationService.acceptInvite(
                new AcceptInviteRequest(created.inviteToken(), "Guntur Lead", "StrongPass123", "9876543210"));
        assertEquals("COORDINATOR", auth.getRole());
        assertFalse(auth.isPrimaryCoordinator());
        assertEquals("Guntur", auth.getAssignedDistrict());
        assertNotNull(storedInv[0].getUsedAt());

        // Single-use guarantee: second attempt fails cleanly
        ResponseStatusException reuseEx = assertThrows(ResponseStatusException.class, () ->
                invitationService.acceptInvite(new AcceptInviteRequest(created.inviteToken(), "Replay", "Pass1234", null)));
        assertEquals(HttpStatus.CONFLICT, reuseEx.getStatusCode());
    }

    @Test
    void subCoordinatorIsRestrictedToAssignedRegionAcrossManagementAndAnalytics() {
        User subGuntur = userWith(2L, "guntur@test.local", Role.COORDINATOR, false, "Andhra Pradesh", "Guntur");
        User incompleteCoord = userWith(3L, "incomplete-coord@test.local", Role.COORDINATOR, true, null, null);
        incompleteCoord.setPhone(null);
        incompleteCoord.setBaseAddress(null);
        WaterIssue vijayawadaIssue = issueWith(100L, 10L, "Poranki, Vijayawada, Andhra Pradesh", "Poranki");
        WaterIssue gunturIssue = issueWith(101L, 10L, "Brodipet 2nd Line, Guntur, Andhra Pradesh", "Lakshmipuram");

        when(userRepository.findByEmail("guntur@test.local")).thenReturn(Optional.of(subGuntur));
        when(userRepository.findByEmail("incomplete-coord@test.local")).thenReturn(Optional.of(incompleteCoord));
        when(issueRepository.findById(100L)).thenReturn(Optional.of(vijayawadaIssue));
        when(issueRepository.findById(101L)).thenReturn(Optional.of(gunturIssue));

        TriageRequest req = new TriageRequest();
        req.setPriority(Priority.HIGH);

        ResponseStatusException incompleteEx = assertThrows(ResponseStatusException.class,
                () -> coordinatorService.triageIssue(101L, req, "incomplete-coord@test.local"));
        assertEquals(HttpStatus.FORBIDDEN, incompleteEx.getStatusCode());

        ResponseStatusException outsideEx = assertThrows(ResponseStatusException.class,
                () -> coordinatorService.triageIssue(100L, req, "guntur@test.local"));
        assertEquals(HttpStatus.FORBIDDEN, outsideEx.getStatusCode());

        when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));
        IssueResponse allowed = coordinatorService.triageIssue(101L, req, "guntur@test.local");
        assertEquals("TRIAGED", allowed.status());

        when(issueRepository.findAll()).thenReturn(List.of(vijayawadaIssue, gunturIssue));
        when(eventRepository.findByIssueIdOrderByCreatedAtAsc(any())).thenReturn(List.of());
        Map<String, Object> scopedPerf = analyticsService.getServicePerformance(null, null, "guntur@test.local");
        assertEquals(1, scopedPerf.get("totalIssues"));
    }

    @Test
    void fakeSubmissionRequiresCoordinatorVerificationAndBansOnThirdStrike() {
        User primary = userWith(1L, "primary@test.local", Role.COORDINATOR, true, null, null);
        User reporter = userWith(20L, "badrep@test.local", Role.REPORTER, false, null, null);

        WaterIssue genuineCandidate = issueWith(200L, 20L, "Poranki Main Rd", "Poranki");
        genuineCandidate.setMlVerificationStatus("UNCERTAIN");
        genuineCandidate.setMlManualReviewRequired(true);
        genuineCandidate.setMlModerationStatus("PENDING_VERIFICATION");

        WaterIssue fake1 = issueWith(201L, 20L, "Poranki Main Rd", "Poranki");
        fake1.setMlVerificationStatus("NEGATIVE");
        fake1.setMlLeakProbability(0.12);
        fake1.setMlManualReviewRequired(true);
        fake1.setMlModerationStatus("PENDING_VERIFICATION");

        WaterIssue fake2 = issueWith(202L, 20L, "Kanuru Main Rd", "Kanuru");
        fake2.setMlVerificationStatus("NEGATIVE");
        fake2.setMlLeakProbability(0.08);
        fake2.setMlManualReviewRequired(true);
        fake2.setMlModerationStatus("PENDING_VERIFICATION");

        WaterIssue fake3 = issueWith(203L, 20L, "Benz Circle Rd", "Benz Circle");
        fake3.setMlVerificationStatus("NEGATIVE");
        fake3.setMlLeakProbability(0.05);
        fake3.setMlManualReviewRequired(true);
        fake3.setMlModerationStatus("PENDING_VERIFICATION");

        when(userRepository.findByEmail("primary@test.local")).thenReturn(Optional.of(primary));
        when(userRepository.findById(20L)).thenReturn(Optional.of(reporter));
        when(userRepository.findByRole(Role.COORDINATOR)).thenReturn(List.of(primary));
        when(issueRepository.findById(200L)).thenReturn(Optional.of(genuineCandidate));
        when(issueRepository.findById(201L)).thenReturn(Optional.of(fake1));
        when(issueRepository.findById(202L)).thenReturn(Optional.of(fake2));
        when(issueRepository.findById(203L)).thenReturn(Optional.of(fake3));
        when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        // Genuine override adds zero strikes
        IssueResponse approved = coordinatorService.moderateMlReport(
                200L, new MlModerationRequest("APPROVE_GENUINE", "Visible hairline leak"), "primary@test.local");
        assertEquals("APPROVED_GENUINE", approved.mlModerationStatus());
        assertEquals(0, reporter.getViolationCount());
        assertEquals(AccountStatus.ACTIVE, reporter.getAccountStatus());

        // Strike 1 -> FIRST_WARNING
        IssueResponse strike1 = coordinatorService.moderateMlReport(
                201L, new MlModerationRequest("CONFIRM_FAKE", "Stock photo"), "primary@test.local");
        assertEquals("CONFIRMED_FAKE", strike1.mlModerationStatus());
        assertEquals(1, reporter.getViolationCount());
        assertEquals(AccountStatus.ACTIVE, reporter.getAccountStatus());

        // Duplicate moderation on same issue rejected
        assertThrows(ResponseStatusException.class, () -> coordinatorService.moderateMlReport(
                201L, new MlModerationRequest("CONFIRM_FAKE", "Retry"), "primary@test.local"));

        // Strike 2 -> FINAL_WARNING
        coordinatorService.moderateMlReport(
                202L, new MlModerationRequest("CONFIRM_FAKE", "Dry road photo"), "primary@test.local");
        assertEquals(2, reporter.getViolationCount());
        assertEquals(AccountStatus.ACTIVE, reporter.getAccountStatus());

        // Strike 3 -> PERMANENT_BAN
        coordinatorService.moderateMlReport(
                203L, new MlModerationRequest("CONFIRM_FAKE", "Unrelated photo"), "primary@test.local");
        assertEquals(3, reporter.getViolationCount());
        assertEquals(AccountStatus.BANNED, reporter.getAccountStatus());
        assertNotNull(reporter.getBannedAt());

        ArgumentCaptor<UserWarning> warningCaptor = ArgumentCaptor.forClass(UserWarning.class);
        verify(warningRepository, times(3)).save(warningCaptor.capture());
        List<String> levels = warningCaptor.getAllValues().stream().map(UserWarning::getWarningLevel).toList();
        assertEquals(List.of("FIRST_WARNING", "FINAL_WARNING", "PERMANENT_BAN"), levels);
    }
}
