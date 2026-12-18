package com.aquasentinel.service;

import com.aquasentinel.dto.CreateIssueRequest;
import com.aquasentinel.dto.FeedbackRequest;
import com.aquasentinel.dto.IssueResponse;
import com.aquasentinel.dto.ReopenRequest;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import com.aquasentinel.entity.*;
import com.aquasentinel.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class IssueServiceTest {

    @Mock private WaterIssueRepository issueRepository;
    @Mock private IssueMediaRepository mediaRepository;
    @Mock private IssueEventRepository eventRepository;
    @Mock private FeedbackRepository feedbackRepository;
    @Mock private WorkOrderRepository workOrderRepository;
    @Mock private ResolutionRepository resolutionRepository;
    @Mock private UserRepository userRepository;
    @Mock private NotificationRepository notificationRepository;

    private IssueService issueService;
    private WaterIssue resolvedIssue;

    @BeforeEach
    void setUp() {
        NotificationService notificationService = new NotificationService(notificationRepository);
        FileStorageService fileStorageService = new FileStorageService();
        issueService = new IssueService(
                issueRepository,
                mediaRepository,
                eventRepository,
                feedbackRepository,
                workOrderRepository,
                resolutionRepository,
                userRepository,
                fileStorageService,
                notificationService
        );

        resolvedIssue = new WaterIssue();
        resolvedIssue.setReporterId(1L);
        resolvedIssue.setCategory(IssueCategory.PIPE_BURST);
        resolvedIssue.setDescription("Burst pipe");
        resolvedIssue.setLatitude(new BigDecimal("12.9716"));
        resolvedIssue.setLongitude(new BigDecimal("77.5946"));
        resolvedIssue.setAddress("Main St");
        resolvedIssue.setObservedAt(Instant.now());
        resolvedIssue.setStatus(IssueStatus.RESOLVED);
        resolvedIssue.setReopenCount(0);
    }

    private User userWithId(Long id, String email) {
        User u = new User() {
            @Override public Long getId() { return id; }
        };
        u.setEmail(email);
        u.setName("Reporter");
        u.setRole(Role.REPORTER);
        u.setPhone("9876543210");
        u.setBaseAddress("Poranki, Vijayawada");
        return u;
    }

    @Test
    void submitFeedback_whenNotResolved_throws409() {
        resolvedIssue.setStatus(IssueStatus.OPEN);
        when(userRepository.findByEmail("rep@test.com")).thenReturn(Optional.of(userWithId(1L, "rep@test.com")));
        when(issueRepository.findById(10L)).thenReturn(Optional.of(resolvedIssue));

        FeedbackRequest req = new FeedbackRequest();
        req.setRating(5);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> issueService.submitFeedback(10L, req, "rep@test.com"));
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
    }

    @Test
    void submitFeedback_whenDuplicateCycle_throws409() {
        when(userRepository.findByEmail("rep@test.com")).thenReturn(Optional.of(userWithId(1L, "rep@test.com")));
        when(issueRepository.findById(10L)).thenReturn(Optional.of(resolvedIssue));
        when(feedbackRepository.existsByIssueIdAndCycle(10L, 0)).thenReturn(true);

        FeedbackRequest req = new FeedbackRequest();
        req.setRating(4);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> issueService.submitFeedback(10L, req, "rep@test.com"));
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
    }

    @Test
    void reopenIssue_whenResolvedAndOwner_incrementsReopenCount() {
        when(userRepository.findByEmail("rep@test.com")).thenReturn(Optional.of(userWithId(1L, "rep@test.com")));
        when(issueRepository.findById(10L)).thenReturn(Optional.of(resolvedIssue));
        when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));
        when(mediaRepository.findByIssueIdOrderByUploadedAtAsc(10L)).thenReturn(List.of());
        when(eventRepository.findByIssueIdOrderByCreatedAtAsc(10L)).thenReturn(List.of());
        when(feedbackRepository.findByIssueIdAndCycle(10L, 1)).thenReturn(Optional.empty());

        ReopenRequest req = new ReopenRequest();
        req.setReason("Still leaking");

        IssueResponse res = issueService.reopenIssue(10L, req, "rep@test.com");
        assertEquals("REOPENED", res.status());
        assertEquals(1, res.reopenCount());
        verify(eventRepository, times(1)).save(any(IssueEvent.class));
        verify(notificationRepository, times(1)).save(any(Notification.class));
    }

    @Test
    void reopenIssue_whenNotOwner_throws403() {
        when(userRepository.findByEmail("other@test.com")).thenReturn(Optional.of(userWithId(99L, "other@test.com")));
        when(issueRepository.findById(10L)).thenReturn(Optional.of(resolvedIssue));

        ReopenRequest req = new ReopenRequest();
        req.setReason("Not my issue");

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> issueService.reopenIssue(10L, req, "other@test.com"));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void getIssueDetail_ownerReporter_succeeds() {
        when(userRepository.findByEmail("rep@test.com")).thenReturn(Optional.of(userWithId(1L, "rep@test.com")));
        when(issueRepository.findById(10L)).thenReturn(Optional.of(resolvedIssue));
        when(mediaRepository.findByIssueIdOrderByUploadedAtAsc(10L)).thenReturn(List.of());
        when(eventRepository.findByIssueIdOrderByCreatedAtAsc(10L)).thenReturn(List.of());
        when(feedbackRepository.findByIssueIdAndCycle(10L, 0)).thenReturn(Optional.empty());

        IssueResponse res = issueService.getIssueDetail(10L, "rep@test.com");
        assertEquals(1L, res.reporterId());
    }

    @Test
    void getIssueDetail_otherReporter_throws403() {
        when(userRepository.findByEmail("other@test.com")).thenReturn(Optional.of(userWithId(99L, "other@test.com")));
        when(issueRepository.findById(10L)).thenReturn(Optional.of(resolvedIssue));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> issueService.getIssueDetail(10L, "other@test.com"));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void getIssueDetail_coordinator_succeeds() {
        User coord = userWithId(5L, "coord@test.com");
        coord.setRole(Role.COORDINATOR);
        coord.setPrimaryCoordinator(true);
        when(userRepository.findByEmail("coord@test.com")).thenReturn(Optional.of(coord));
        when(issueRepository.findById(10L)).thenReturn(Optional.of(resolvedIssue));
        when(mediaRepository.findByIssueIdOrderByUploadedAtAsc(10L)).thenReturn(List.of());
        when(eventRepository.findByIssueIdOrderByCreatedAtAsc(10L)).thenReturn(List.of());
        when(feedbackRepository.findByIssueIdAndCycle(10L, 0)).thenReturn(Optional.empty());

        IssueResponse res = issueService.getIssueDetail(10L, "coord@test.com");
        assertEquals(1L, res.reporterId());
    }

    @Test
    void getIssueDetail_unassignedTechnician_throws403() {
        User tech = userWithId(7L, "tech@test.com");
        tech.setRole(Role.TECHNICIAN);
        when(userRepository.findByEmail("tech@test.com")).thenReturn(Optional.of(tech));
        when(issueRepository.findById(10L)).thenReturn(Optional.of(resolvedIssue));
        when(workOrderRepository.existsByIssueIdAndTechnicianId(null, 7L)).thenReturn(false);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> issueService.getIssueDetail(10L, "tech@test.com"));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void createIssue_missingSeverity_failsValidation() {
        Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
        CreateIssueRequest req = new CreateIssueRequest();
        req.setCategory(IssueCategory.PIPE_BURST);
        req.setDescription("Leak");
        req.setLatitude(new BigDecimal("12.97"));
        req.setLongitude(new BigDecimal("77.59"));
        req.setAddress("Main St");
        req.setObservedAt(Instant.now().minusSeconds(60));
        req.setSeverity(null);

        var violations = validator.validate(req);
        assertFalse(violations.isEmpty());
        assertTrue(violations.stream().anyMatch(v -> v.getPropertyPath().toString().equals("severity")));
    }

    @Test
    void createIssue_validSeverity_succeeds() {
        when(userRepository.findByEmail("rep@test.com")).thenReturn(Optional.of(userWithId(1L, "rep@test.com")));
        when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));

        CreateIssueRequest req = new CreateIssueRequest();
        req.setCategory(IssueCategory.PIPE_BURST);
        req.setDescription("Leak");
        req.setLatitude(new BigDecimal("12.97"));
        req.setLongitude(new BigDecimal("77.59"));
        req.setAddress("Main St");
        req.setObservedAt(Instant.now().minusSeconds(60));
        req.setSeverity(Priority.HIGH);

        IssueResponse res = issueService.createIssue(req, "rep@test.com");
        assertEquals("HIGH", res.severity());
    }

    @Test
    void createIssue_incompleteProfile_throws403() {
        User incomplete = userWithId(2L, "incomplete@test.com");
        incomplete.setPhone(null);
        incomplete.setBaseAddress(null);
        when(userRepository.findByEmail("incomplete@test.com")).thenReturn(Optional.of(incomplete));

        CreateIssueRequest req = new CreateIssueRequest();
        req.setCategory(IssueCategory.PIPE_BURST);
        req.setDescription("Leak");
        req.setLatitude(new BigDecimal("12.97"));
        req.setLongitude(new BigDecimal("77.59"));
        req.setAddress("Main St");
        req.setObservedAt(Instant.now().minusSeconds(60));
        req.setSeverity(Priority.HIGH);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> issueService.createIssue(req, "incomplete@test.com"));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void priorityConverter_normalizesMixedCaseAndUnknownValues() {
        PriorityConverter converter = new PriorityConverter();
        assertEquals(Priority.HIGH, converter.convertToEntityAttribute("High"));
        assertEquals(Priority.MEDIUM, converter.convertToEntityAttribute("unexpected_value"));
        assertNull(converter.convertToEntityAttribute(null));
    }
}
