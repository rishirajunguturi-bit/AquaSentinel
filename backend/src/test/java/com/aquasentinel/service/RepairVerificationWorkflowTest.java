package com.aquasentinel.service;

import com.aquasentinel.dto.*;
import com.aquasentinel.entity.*;
import com.aquasentinel.exception.UnprocessableEntityException;
import com.aquasentinel.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RepairVerificationWorkflowTest {

    @Mock private WorkOrderRepository workOrderRepository;
    @Mock private WaterIssueRepository issueRepository;
    @Mock private IssueMediaRepository mediaRepository;
    @Mock private IssueEventRepository eventRepository;
    @Mock private ResolutionRepository resolutionRepository;
    @Mock private FeedbackRepository feedbackRepository;
    @Mock private UserRepository userRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private RepairVerificationSubmissionRepository verificationRepository;

    private TechnicianService technicianService;
    private CoordinatorService coordinatorService;
    private IssueService issueService;

    private User reporter;
    private User technician;
    private User coordinator;
    private WaterIssue issue;
    private WorkOrder workOrder;
    private Resolution storedResolution;
    private final List<RepairVerificationSubmission> storedSubmissions = new ArrayList<>();
    private final List<IssueMedia> storedMedia = new ArrayList<>();
    private final List<Notification> sentNotifications = new ArrayList<>();
    private Feedback storedFeedback;

    @BeforeEach
    void setUp() {
        NotificationService notificationService = new NotificationService(notificationRepository);
        FileStorageService fileStorageService = new FileStorageService();

        technicianService = new TechnicianService(
                workOrderRepository, issueRepository, mediaRepository, eventRepository,
                resolutionRepository, userRepository, fileStorageService, notificationService, verificationRepository
        );
        coordinatorService = new CoordinatorService(
                issueRepository, eventRepository, workOrderRepository, userRepository, notificationService
        );
        coordinatorService.setResolutionRepository(resolutionRepository);
        coordinatorService.setVerificationRepository(verificationRepository);

        issueService = new IssueService(
                issueRepository, mediaRepository, eventRepository, feedbackRepository,
                workOrderRepository, resolutionRepository, userRepository, fileStorageService, notificationService
        );
        issueService.setVerificationRepository(verificationRepository);

        reporter = userWith(1L, "reporter@test.local", Role.REPORTER, false);
        technician = userWith(2L, "tech@test.local", Role.TECHNICIAN, false);
        coordinator = userWith(3L, "coord@test.local", Role.COORDINATOR, true);

        issue = new WaterIssue() {
            @Override public Long getId() { return 100L; }
        };
        issue.setReporterId(1L);
        issue.setCategory(IssueCategory.PIPE_BURST);
        issue.setDescription("Main pipe leaking");
        issue.setLatitude(new BigDecimal("16.500000"));
        issue.setLongitude(new BigDecimal("80.650000"));
        issue.setAddress("Poranki, Vijayawada");
        issue.setPriority(Priority.HIGH);
        issue.setStatus(IssueStatus.IN_PROGRESS);

        workOrder = new WorkOrder() {
            @Override public Long getId() { return 200L; }
            @Override public Instant getCreatedAt() { return Instant.now().minus(2, ChronoUnit.HOURS); }
        };
        workOrder.setIssue(issue);
        workOrder.setTechnicianId(2L);
        workOrder.setAssignedBy(3L);
        workOrder.setDueAt(Instant.now().plus(24, ChronoUnit.HOURS));
        workOrder.setStatus(IssueStatus.IN_PROGRESS);

        lenient().when(userRepository.findByEmail("reporter@test.local")).thenReturn(Optional.of(reporter));
        lenient().when(userRepository.findByEmail("tech@test.local")).thenReturn(Optional.of(technician));
        lenient().when(userRepository.findByEmail("coord@test.local")).thenReturn(Optional.of(coordinator));
        lenient().when(userRepository.findById(1L)).thenReturn(Optional.of(reporter));
        lenient().when(userRepository.findById(2L)).thenReturn(Optional.of(technician));
        lenient().when(userRepository.findById(3L)).thenReturn(Optional.of(coordinator));
        lenient().when(userRepository.findByRole(Role.COORDINATOR)).thenReturn(List.of(coordinator));

        lenient().when(issueRepository.findById(100L)).thenReturn(Optional.of(issue));
        lenient().when(workOrderRepository.findById(200L)).thenReturn(Optional.of(workOrder));
        lenient().when(workOrderRepository.findFirstByIssueIdOrderByCreatedAtDesc(100L)).thenReturn(Optional.of(workOrder));
        lenient().when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));
        lenient().when(workOrderRepository.save(any(WorkOrder.class))).thenAnswer(inv -> inv.getArgument(0));

        lenient().when(mediaRepository.save(any(IssueMedia.class))).thenAnswer(inv -> {
            IssueMedia m = inv.getArgument(0);
            storedMedia.add(m);
            return m;
        });
        lenient().when(mediaRepository.findByIssueIdOrderByUploadedAtAsc(100L)).thenAnswer(inv -> new ArrayList<>(storedMedia));

        lenient().when(resolutionRepository.findByWorkOrderId(200L)).thenAnswer(inv -> Optional.ofNullable(storedResolution));
        lenient().when(resolutionRepository.save(any(Resolution.class))).thenAnswer(inv -> {
            storedResolution = inv.getArgument(0);
            return storedResolution;
        });

        lenient().when(verificationRepository.save(any(RepairVerificationSubmission.class))).thenAnswer(inv -> {
            RepairVerificationSubmission sub = inv.getArgument(0);
            if (!storedSubmissions.contains(sub)) storedSubmissions.add(sub);
            return sub;
        });
        lenient().when(verificationRepository.findFirstByWorkOrderIdOrderBySubmissionNumberDesc(200L))
                .thenAnswer(inv -> storedSubmissions.isEmpty()
                        ? Optional.empty()
                        : Optional.of(storedSubmissions.get(storedSubmissions.size() - 1)));
        lenient().when(verificationRepository.findByWorkOrderIdOrderBySubmissionNumberAsc(200L))
                .thenAnswer(inv -> new ArrayList<>(storedSubmissions));
        lenient().when(verificationRepository.findByIssueIdOrderBySubmissionNumberAsc(100L))
                .thenAnswer(inv -> new ArrayList<>(storedSubmissions));
        lenient().when(verificationRepository.countByWorkOrderId(200L))
                .thenAnswer(inv -> (long) storedSubmissions.size());
        lenient().when(verificationRepository.findByVerificationStatusOrderBySubmittedAtDesc(anyString()))
                .thenAnswer(inv -> {
                    String st = inv.getArgument(0);
                    return storedSubmissions.stream().filter(s -> st.equals(s.getVerificationStatus())).toList();
                });

        lenient().when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> {
            Notification n = inv.getArgument(0);
            sentNotifications.add(n);
            return n;
        });

        lenient().when(feedbackRepository.existsByIssueIdAndCycle(eq(100L), anyInt()))
                .thenAnswer(inv -> storedFeedback != null);
        lenient().when(feedbackRepository.save(any(Feedback.class))).thenAnswer(inv -> {
            storedFeedback = inv.getArgument(0);
            return storedFeedback;
        });
    }

    private User userWith(Long id, String email, Role role, boolean primary) {
        User u = new User() {
            @Override public Long getId() { return id; }
        };
        u.setEmail(email);
        u.setName(role.name() + "_" + id);
        u.setRole(role);
        u.setPhone("9999999999");
        u.setBaseAddress("Poranki, Vijayawada");
        u.setPrimaryCoordinator(primary);
        u.setAccountStatus(AccountStatus.ACTIVE);
        return u;
    }

    @Test
    void test1_technicianUploadsBeforeAfter_movesToPendingVerification_feedbackBlocked() {
        MockMultipartFile before = new MockMultipartFile("beforeFile", "before.jpg", "image/jpeg", new byte[]{1, 2});
        MockMultipartFile after = new MockMultipartFile("file", "after.jpg", "image/jpeg", new byte[]{3, 4});

        ResolutionResponse res = technicianService.submitResolution(
                200L, "Sealed joint", Instant.now(), before, after, "tech@test.local");

        assertEquals("PENDING_VERIFICATION", res.verificationStatus());
        assertEquals("Repair evidence submitted successfully. Waiting for coordinator verification.", res.message());
        assertEquals(IssueStatus.PENDING_VERIFICATION, issue.getStatus());
        assertEquals(IssueStatus.PENDING_VERIFICATION, workOrder.getStatus());
        assertTrue(sentNotifications.stream().noneMatch(n -> n.getUserId().equals(1L)));
        assertTrue(sentNotifications.stream().anyMatch(n -> n.getUserId().equals(3L) && "VERIFICATION_REQUIRED".equals(n.getType())));

        FeedbackRequest fb = new FeedbackRequest();
        fb.setRating(5);
        fb.setComment("Looks good");
        ResponseStatusException fbEx = assertThrows(ResponseStatusException.class,
                () -> issueService.submitFeedback(100L, fb, "reporter@test.local"));
        assertEquals(HttpStatus.CONFLICT, fbEx.getStatusCode());
    }

    @Test
    void test2_coordinatorApproves_resolvesIssue_notifiesReporter_enablesSingleFeedback() {
        MockMultipartFile before = new MockMultipartFile("beforeFile", "before.jpg", "image/jpeg", new byte[]{1, 2});
        MockMultipartFile after = new MockMultipartFile("file", "after.jpg", "image/jpeg", new byte[]{3, 4});
        technicianService.submitResolution(200L, "Replaced elbow", Instant.now(), before, after, "tech@test.local");
        sentNotifications.clear();

        List<PendingVerificationResponse> pending = coordinatorService.listVerifications("PENDING_VERIFICATION", "coord@test.local");
        assertEquals(1, pending.size());
        assertEquals(100L, pending.get(0).issueId());

        IssueResponse approved = coordinatorService.approveVerification(100L, "coord@test.local");
        assertEquals("RESOLVED", approved.status());
        assertEquals(IssueStatus.RESOLVED, workOrder.getStatus());
        assertEquals("APPROVED", storedSubmissions.get(0).getVerificationStatus());
        assertEquals(3L, storedSubmissions.get(0).getCoordinatorId());
        assertNotNull(storedSubmissions.get(0).getVerifiedAt());

        assertTrue(sentNotifications.stream().anyMatch(n -> n.getUserId().equals(1L) && "REPAIR_APPROVED".equals(n.getType())));

        // Duplicate approve must fail with 409 Conflict
        ResponseStatusException dupEx = assertThrows(ResponseStatusException.class,
                () -> coordinatorService.approveVerification(100L, "coord@test.local"));
        assertEquals(HttpStatus.CONFLICT, dupEx.getStatusCode());

        // Feedback works once, fails on second submit
        FeedbackRequest fb = new FeedbackRequest();
        fb.setRating(5);
        fb.setComment("Verified and dry!");
        IssueResponse.FeedbackItem createdFb = issueService.submitFeedback(100L, fb, "reporter@test.local");
        assertEquals(5, createdFb.rating());
        assertThrows(ResponseStatusException.class,
                () -> issueService.submitFeedback(100L, fb, "reporter@test.local"));
    }

    @Test
    void test3_coordinatorRejects_requiresRework_notifiesTechOnly_preservesHistoryOnResubmit() {
        MockMultipartFile before1 = new MockMultipartFile("beforeFile", "b1.jpg", "image/jpeg", new byte[]{1, 2});
        MockMultipartFile after1 = new MockMultipartFile("file", "a1.jpg", "image/jpeg", new byte[]{3, 4});
        technicianService.submitResolution(200L, "Patched pipe", Instant.now(), before1, after1, "tech@test.local");
        sentNotifications.clear();

        // Missing rejection reason fails
        assertThrows(UnprocessableEntityException.class,
                () -> coordinatorService.rejectVerification(100L, new VerificationRejectRequest("   "), "coord@test.local"));

        IssueResponse rejected = coordinatorService.rejectVerification(
                100L, new VerificationRejectRequest("Water still dripping in after photo"), "coord@test.local");
        assertEquals("REWORK_REQUIRED", rejected.status());
        assertEquals(IssueStatus.REWORK_REQUIRED, workOrder.getStatus());
        assertEquals("REJECTED", storedSubmissions.get(0).getVerificationStatus());
        assertEquals("Water still dripping in after photo", storedSubmissions.get(0).getRejectionReason());

        // Reporter did NOT receive any notification; Technician DID receive rejection reason
        assertTrue(sentNotifications.stream().noneMatch(n -> n.getUserId().equals(1L)));
        assertTrue(sentNotifications.stream().anyMatch(
                n -> n.getUserId().equals(2L) && n.getMessage().contains("Water still dripping in after photo")));

        // Feedback still blocked on REWORK_REQUIRED
        FeedbackRequest fb = new FeedbackRequest();
        fb.setRating(4);
        assertThrows(ResponseStatusException.class,
                () -> issueService.submitFeedback(100L, fb, "reporter@test.local"));

        // Duplicate reject fails
        assertThrows(ResponseStatusException.class,
                () -> coordinatorService.rejectVerification(100L, new VerificationRejectRequest("Again"), "coord@test.local"));

        // Technician transitions REWORK_REQUIRED -> IN_PROGRESS -> resubmits NEW before/after photos
        UpdateWorkOrderStatusRequest resumeReq = new UpdateWorkOrderStatusRequest();
        resumeReq.setStatus(IssueStatus.IN_PROGRESS);
        technicianService.updateStatus(200L, resumeReq, "tech@test.local");
        assertEquals(IssueStatus.IN_PROGRESS, issue.getStatus());

        // Attempting resubmit without fresh before photo must fail
        MockMultipartFile after2 = new MockMultipartFile("file", "a2.jpg", "image/jpeg", new byte[]{5, 6});
        assertThrows(UnprocessableEntityException.class,
                () -> technicianService.submitResolution(200L, "Replaced coupling", Instant.now(), null, after2, "tech@test.local"));

        MockMultipartFile before2 = new MockMultipartFile("beforeFile", "b2.jpg", "image/jpeg", new byte[]{7, 8});
        ResolutionResponse resubmitted = technicianService.submitResolution(
                200L, "Replaced coupling and pressure tested", Instant.now(), before2, after2, "tech@test.local");

        assertEquals(2, resubmitted.submissionCount());
        assertEquals("PENDING_VERIFICATION", resubmitted.verificationStatus());
        assertEquals(2, storedSubmissions.size());
        assertEquals("REJECTED", storedSubmissions.get(0).getVerificationStatus());
        assertEquals("PENDING_VERIFICATION", storedSubmissions.get(1).getVerificationStatus());
    }
}
