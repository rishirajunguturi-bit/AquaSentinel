package com.aquasentinel.service;

import com.aquasentinel.dto.FeedbackRequest;
import com.aquasentinel.dto.IssueResponse;
import com.aquasentinel.dto.ReopenRequest;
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
}
