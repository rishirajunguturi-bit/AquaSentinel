package com.aquasentinel.service;

import com.aquasentinel.dto.DuplicateCandidateResponse;
import com.aquasentinel.dto.IssueResponse;
import com.aquasentinel.dto.MlAnalysisResult;
import com.aquasentinel.dto.TriageRequest;
import com.aquasentinel.entity.*;
import com.aquasentinel.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MlWorkflowTest {

    @Mock private WaterIssueRepository issueRepository;
    @Mock private IssueMediaRepository mediaRepository;
    @Mock private IssueEventRepository eventRepository;
    @Mock private FeedbackRepository feedbackRepository;
    @Mock private WorkOrderRepository workOrderRepository;
    @Mock private ResolutionRepository resolutionRepository;
    @Mock private UserRepository userRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private LeakMlAnalyzer leakMlAnalyzer;

    private IssueService issueService;
    private CoordinatorService coordinatorService;

    @BeforeEach
    void setUp() {
        NotificationService notificationService = new NotificationService(notificationRepository);
        FileStorageService stubStorage = new FileStorageService() {
            @Override
            public String storeImage(MultipartFile file) {
                return "stored-evidence.jpg";
            }
        };

        coordinatorService = new CoordinatorService(
                issueRepository, eventRepository, workOrderRepository,
                userRepository, notificationService, leakMlAnalyzer
        );
        ReflectionTestUtils.setField(coordinatorService, "duplicateRadiusMeters", 30.0);
        ReflectionTestUtils.setField(coordinatorService, "visualDuplicateRadiusMeters", 150.0);
        ReflectionTestUtils.setField(coordinatorService, "visualDuplicateThreshold", 0.75);

        issueService = new IssueService(
                issueRepository, mediaRepository, eventRepository, feedbackRepository,
                workOrderRepository, resolutionRepository, userRepository,
                stubStorage, notificationService, leakMlAnalyzer, coordinatorService
        );
    }

    private User userWithId(Long id, String email, Role role) {
        User u = new User() {
            @Override public Long getId() { return id; }
        };
        u.setEmail(email);
        u.setName(role.name() + " " + id);
        u.setRole(role);
        u.setPhone("9876543210");
        u.setBaseAddress("Poranki, Vijayawada");
        if (role == Role.COORDINATOR) {
            u.setPrimaryCoordinator(true);
        }
        return u;
    }

    private WaterIssue issueWith(Long id, Long reporterId, BigDecimal lat, BigDecimal lng) {
        WaterIssue wi = new WaterIssue() {
            @Override public Long getId() { return id; }
        };
        wi.setReporterId(reporterId);
        wi.setCategory(IssueCategory.PIPE_BURST);
        wi.setDescription("Main line leaking");
        wi.setLatitude(lat);
        wi.setLongitude(lng);
        wi.setAddress("Poranki Main Rd");
        wi.setObservedAt(Instant.now().minusSeconds(1800));
        wi.setSeverity(Priority.HIGH);
        wi.setStatus(IssueStatus.OPEN);
        return wi;
    }

    @Test
    void addMedia_uncertainPrediction_flagsManualReviewAndNotifiesCoordinator() throws Exception {
        WaterIssue issue = issueWith(11L, 1L, new BigDecimal("16.480000"), new BigDecimal("80.710000"));
        User reporter = userWithId(1L, "rep@test.com", Role.REPORTER);
        User coordinator = userWithId(99L, "coord@test.com", Role.COORDINATOR);

        when(userRepository.findByEmail("rep@test.com")).thenReturn(Optional.of(reporter));
        when(issueRepository.findById(11L)).thenReturn(Optional.of(issue));
        when(leakMlAnalyzer.analyzeImage(any(byte[].class))).thenReturn(
                new MlAnalysisResult("UNCERTAIN", 0.49, true, "aquasentinel-mobilenetv3-binary-v2",
                        false, "Binary classifier only.", "1.0,0.0")
        );
        when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));
        when(mediaRepository.save(any(IssueMedia.class))).thenAnswer(inv -> {
            IssueMedia media = inv.getArgument(0);
            ReflectionTestUtils.setField(media, "id", 501L);
            return media;
        });
        when(userRepository.findByRole(Role.COORDINATOR)).thenReturn(List.of(coordinator));
        when(issueRepository.findDuplicateBoundingBoxCandidates(any(), eq(11L), anyList(), any(), any(), any(), any()))
                .thenReturn(List.of());

        MockMultipartFile file = new MockMultipartFile("file", "blurry.jpg", "image/jpeg", new byte[]{1, 2, 3, 4});
        IssueResponse.MediaItem saved = issueService.addMedia(11L, file, "rep@test.com");

        assertNotNull(saved.fileUrl());
        assertTrue(saved.fileUrl().contains("stored-evidence.jpg"));
        assertEquals("UNCERTAIN", issue.getMlVerificationStatus());
        assertTrue(issue.isMlManualReviewRequired());
        assertEquals(0.49, issue.getMlLeakProbability());

        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository, atLeastOnce()).save(notifCaptor.capture());
        assertTrue(notifCaptor.getAllValues().stream()
                .anyMatch(n -> "ML_REVIEW".equals(n.getType()) && n.getUserId().equals(99L)));
    }

    @Test
    void addMedia_positivePredictionWithNearbyVisualMatch_notifiesCoordinatorOfDuplicate() throws Exception {
        WaterIssue issue = issueWith(12L, 1L, new BigDecimal("16.480000"), new BigDecimal("80.710000"));
        WaterIssue existing = issueWith(8L, 2L, new BigDecimal("16.480500"), new BigDecimal("80.710000")); // ~55m away
        existing.setMlEmbedding("1.0,0.0");

        User reporter = userWithId(1L, "rep@test.com", Role.REPORTER);
        User coordinator = userWithId(99L, "coord@test.com", Role.COORDINATOR);

        when(userRepository.findByEmail("rep@test.com")).thenReturn(Optional.of(reporter));
        when(issueRepository.findById(12L)).thenReturn(Optional.of(issue));
        when(leakMlAnalyzer.analyzeImage(any(byte[].class))).thenReturn(
                new MlAnalysisResult("POSITIVE", 0.92, false, "aquasentinel-mobilenetv3-binary-v2",
                        false, "Binary classifier only.", "0.98,0.20")
        );
        when(leakMlAnalyzer.cosineSimilarity(anyString(), eq("1.0,0.0"))).thenReturn(0.95);
        when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));
        when(mediaRepository.save(any(IssueMedia.class))).thenAnswer(inv -> {
            IssueMedia media = inv.getArgument(0);
            ReflectionTestUtils.setField(media, "id", 502L);
            return media;
        });
        when(userRepository.findByRole(Role.COORDINATOR)).thenReturn(List.of(coordinator));
        when(issueRepository.findDuplicateBoundingBoxCandidates(any(), eq(12L), anyList(), any(), any(), any(), any()))
                .thenReturn(List.of(existing));

        MockMultipartFile file = new MockMultipartFile("file", "leak.jpg", "image/jpeg", new byte[]{5, 6, 7, 8});
        issueService.addMedia(12L, file, "rep@test.com");

        assertEquals("POSITIVE", issue.getMlVerificationStatus());
        assertFalse(issue.isMlManualReviewRequired());

        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository, atLeastOnce()).save(notifCaptor.capture());
        assertTrue(notifCaptor.getAllValues().stream()
                .anyMatch(n -> "DUPLICATE_ALERT".equals(n.getType()) && n.getMessage().contains("#12")));
    }

    @Test
    void coordinatorService_ranksVisualMatchWithin150mAndAllowsCriticalOverrideAndMerge() {
        WaterIssue target = issueWith(20L, 1L, new BigDecimal("16.480000"), new BigDecimal("80.710000"));
        target.setMlEmbedding("1.0,0.0");

        // ~80m away with high visual similarity (>= 75%)
        WaterIssue visualMatch = issueWith(15L, 2L, new BigDecimal("16.480720"), new BigDecimal("80.710000"));
        visualMatch.setMlEmbedding("0.9,0.1");

        // ~100m away with low visual similarity -> excluded (outside 30m GPS & below 75% visual)
        WaterIssue unrelated = issueWith(16L, 3L, new BigDecimal("16.480900"), new BigDecimal("80.710000"));
        unrelated.setMlEmbedding("0.0,1.0");

        when(issueRepository.findById(20L)).thenReturn(Optional.of(target));
        when(issueRepository.findDuplicateBoundingBoxCandidates(any(), eq(20L), anyList(), any(), any(), any(), any()))
                .thenReturn(List.of(visualMatch, unrelated));
        when(leakMlAnalyzer.cosineSimilarity(eq("1.0,0.0"), eq("0.9,0.1"))).thenReturn(0.92);
        when(leakMlAnalyzer.cosineSimilarity(eq("1.0,0.0"), eq("0.0,1.0"))).thenReturn(0.18);

        List<DuplicateCandidateResponse> candidates = coordinatorService.getDuplicateCandidates(20L);
        assertEquals(1, candidates.size());
        assertEquals(15L, candidates.get(0).id());
        assertEquals(92.0, candidates.get(0).visualSimilarityPercent());
        assertTrue(candidates.get(0).matchReason().toLowerCase().contains("visual"));

        // Coordinator overrides priority to CRITICAL
        User coord = userWithId(99L, "coord@test.com", Role.COORDINATOR);
        when(userRepository.findByEmail("coord@test.com")).thenReturn(Optional.of(coord));
        when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));
        when(leakMlAnalyzer.supportsSeverityClassification()).thenReturn(false);
        when(leakMlAnalyzer.getSeverityModelNote()).thenReturn("Binary classifier only.");

        TriageRequest overrideReq = new TriageRequest();
        overrideReq.setPriority(Priority.CRITICAL);
        overrideReq.setNote("Hospital main feed impacted");

        IssueResponse triaged = coordinatorService.triageIssue(20L, overrideReq, "coord@test.com");
        assertEquals("CRITICAL", triaged.priority());
        assertFalse(triaged.supportsSeverityClassification());
        assertNotNull(triaged.suggestedPriority());

        // Coordinator merges 21L into visual match 15L (even at 80m because visual similarity >= 75%)
        WaterIssue mergeTarget = issueWith(21L, 1L, new BigDecimal("16.480000"), new BigDecimal("80.710000"));
        mergeTarget.setMlEmbedding("1.0,0.0");
        when(issueRepository.findById(21L)).thenReturn(Optional.of(mergeTarget));
        when(issueRepository.findById(15L)).thenReturn(Optional.of(visualMatch));

        TriageRequest mergeReq = new TriageRequest();
        mergeReq.setDuplicateOf(15L);

        IssueResponse merged = coordinatorService.triageIssue(21L, mergeReq, "coord@test.com");
        assertEquals("DUPLICATE", merged.status());
    }
}
