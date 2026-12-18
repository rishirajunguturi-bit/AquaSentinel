package com.aquasentinel.service;

import com.aquasentinel.dto.AssignRequest;
import com.aquasentinel.dto.IssueResponse;
import com.aquasentinel.dto.TriageRequest;
import com.aquasentinel.dto.WorkOrderResponse;
import com.aquasentinel.entity.*;
import com.aquasentinel.exception.GlobalExceptionHandler;
import com.aquasentinel.exception.UnprocessableEntityException;
import com.aquasentinel.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CoordinatorServiceTest {

    @Mock private WaterIssueRepository issueRepository;
    @Mock private IssueEventRepository eventRepository;
    @Mock private WorkOrderRepository workOrderRepository;
    @Mock private UserRepository userRepository;
    @Mock private NotificationRepository notificationRepository;

    private CoordinatorService coordinatorService;

    @BeforeEach
    void setUp() {
        NotificationService notificationService = new NotificationService(notificationRepository);
        coordinatorService = new CoordinatorService(
                issueRepository,
                eventRepository,
                workOrderRepository,
                userRepository,
                notificationService
        );
    }

    private User userWithId(Long id, String email, Role role) {
        User u = new User() {
            @Override public Long getId() { return id; }
        };
        u.setEmail(email);
        u.setName(role.name());
        u.setRole(role);
        return u;
    }

    private WaterIssue issueWith(Long id, IssueStatus status, Priority priority) {
        WaterIssue wi = new WaterIssue() {
            @Override public Long getId() { return id; }
        };
        wi.setReporterId(10L);
        wi.setCategory(IssueCategory.PIPE_BURST);
        wi.setDescription("Leak");
        wi.setLatitude(new BigDecimal("12.97"));
        wi.setLongitude(new BigDecimal("77.59"));
        wi.setAddress("Main St");
        wi.setObservedAt(Instant.now());
        wi.setStatus(status);
        wi.setPriority(priority);
        return wi;
    }

    @Test
    void triageIssue_openToTriaged_succeeds() {
        when(userRepository.findByEmail("coord@test.com")).thenReturn(Optional.of(userWithId(1L, "coord@test.com", Role.COORDINATOR)));
        when(issueRepository.findById(5L)).thenReturn(Optional.of(issueWith(5L, IssueStatus.OPEN, null)));
        when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));

        TriageRequest req = new TriageRequest();
        req.setPriority(Priority.HIGH);

        IssueResponse res = coordinatorService.triageIssue(5L, req, "coord@test.com");
        assertEquals("TRIAGED", res.status());
        assertEquals("HIGH", res.priority());
        verify(eventRepository).save(any(IssueEvent.class));
        verify(notificationRepository).save(any(Notification.class));
    }

    @Test
    void triageIssue_resolvedToTriaged_throws409() {
        when(userRepository.findByEmail("coord@test.com")).thenReturn(Optional.of(userWithId(1L, "coord@test.com", Role.COORDINATOR)));
        when(issueRepository.findById(5L)).thenReturn(Optional.of(issueWith(5L, IssueStatus.RESOLVED, Priority.LOW)));

        TriageRequest req = new TriageRequest();
        req.setPriority(Priority.HIGH);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> coordinatorService.triageIssue(5L, req, "coord@test.com"));
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
    }

    @Test
    void triageIssue_selfDuplicate_throws422() {
        when(userRepository.findByEmail("coord@test.com")).thenReturn(Optional.of(userWithId(1L, "coord@test.com", Role.COORDINATOR)));
        when(issueRepository.findById(5L)).thenReturn(Optional.of(issueWith(5L, IssueStatus.OPEN, null)));

        TriageRequest req = new TriageRequest();
        req.setDuplicateOf(5L);

        assertThrows(UnprocessableEntityException.class,
                () -> coordinatorService.triageIssue(5L, req, "coord@test.com"));
    }

    @Test
    void triageIssue_duplicateOfDuplicate_throws422() {
        when(userRepository.findByEmail("coord@test.com")).thenReturn(Optional.of(userWithId(1L, "coord@test.com", Role.COORDINATOR)));
        when(issueRepository.findById(5L)).thenReturn(Optional.of(issueWith(5L, IssueStatus.OPEN, null)));
        when(issueRepository.findById(6L)).thenReturn(Optional.of(issueWith(6L, IssueStatus.DUPLICATE, null)));

        TriageRequest req = new TriageRequest();
        req.setDuplicateOf(6L);

        assertThrows(UnprocessableEntityException.class,
                () -> coordinatorService.triageIssue(5L, req, "coord@test.com"));
    }

    @Test
    void assignIssue_whenTriagedWithPriority_succeeds() {
        when(userRepository.findByEmail("coord@test.com")).thenReturn(Optional.of(userWithId(1L, "coord@test.com", Role.COORDINATOR)));
        when(issueRepository.findById(5L)).thenReturn(Optional.of(issueWith(5L, IssueStatus.TRIAGED, Priority.HIGH)));
        when(workOrderRepository.existsByIssueIdAndStatusIn(eq(5L), anyList())).thenReturn(false);
        when(userRepository.findById(2L)).thenReturn(Optional.of(userWithId(2L, "tech@test.com", Role.TECHNICIAN)));
        when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));
        when(workOrderRepository.save(any(WorkOrder.class))).thenAnswer(inv -> inv.getArgument(0));

        AssignRequest req = new AssignRequest();
        req.setTechnicianId(2L);
        req.setDueAt(Instant.now().plus(1, ChronoUnit.DAYS));

        WorkOrderResponse res = coordinatorService.assignIssue(5L, req, "coord@test.com");
        assertEquals("ASSIGNED", res.status());
        assertEquals(1L, res.assignedBy());
        verify(eventRepository).save(any(IssueEvent.class));
        verify(notificationRepository).save(any(Notification.class));
    }

    @Test
    void assignIssue_whenNotTriaged_throws409() {
        when(userRepository.findByEmail("coord@test.com")).thenReturn(Optional.of(userWithId(1L, "coord@test.com", Role.COORDINATOR)));
        when(issueRepository.findById(5L)).thenReturn(Optional.of(issueWith(5L, IssueStatus.OPEN, null)));

        AssignRequest req = new AssignRequest();
        req.setTechnicianId(2L);
        req.setDueAt(Instant.now().plus(1, ChronoUnit.DAYS));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> coordinatorService.assignIssue(5L, req, "coord@test.com"));
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
    }

    @Test
    void globalExceptionHandler_mapsOptimisticLockTo409_and422() {
        GlobalExceptionHandler handler = new GlobalExceptionHandler();
        ResponseEntity<Map<String, String>> lockRes = handler.handleOptimisticLock(
                new ObjectOptimisticLockingFailureException(WaterIssue.class, 5L));
        assertEquals(HttpStatus.CONFLICT, lockRes.getStatusCode());

        ResponseEntity<Map<String, String>> unprocRes = handler.handleUnprocessable(
                new UnprocessableEntityException("Invalid duplicate"));
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, unprocRes.getStatusCode());
    }
}
