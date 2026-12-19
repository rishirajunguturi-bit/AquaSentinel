package com.aquasentinel.service;

import com.aquasentinel.dto.ResolutionResponse;
import com.aquasentinel.dto.UpdateWorkOrderStatusRequest;
import com.aquasentinel.dto.WorkOrderDetailResponse;
import com.aquasentinel.entity.*;
import com.aquasentinel.exception.UnprocessableEntityException;
import com.aquasentinel.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TechnicianServiceTest {

    @Mock private WorkOrderRepository workOrderRepository;
    @Mock private WaterIssueRepository issueRepository;
    @Mock private IssueMediaRepository mediaRepository;
    @Mock private IssueEventRepository eventRepository;
    @Mock private ResolutionRepository resolutionRepository;
    @Mock private UserRepository userRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private RepairVerificationSubmissionRepository verificationRepository;

    private TechnicianService technicianService;
    private WorkOrder workOrder;
    private WaterIssue issue;

    @BeforeEach
    void setUp() {
        NotificationService notificationService = new NotificationService(notificationRepository);
        FileStorageService fileStorageService = new FileStorageService();
        technicianService = new TechnicianService(
                workOrderRepository,
                issueRepository,
                mediaRepository,
                eventRepository,
                resolutionRepository,
                userRepository,
                fileStorageService,
                notificationService,
                verificationRepository
        );

        issue = new WaterIssue() {
            @Override public Long getId() { return 10L; }
        };
        issue.setReporterId(1L);
        issue.setCategory(IssueCategory.PIPE_BURST);
        issue.setDescription("Burst pipe");
        issue.setLatitude(new BigDecimal("12.97"));
        issue.setLongitude(new BigDecimal("77.59"));
        issue.setAddress("Main St");
        issue.setPriority(Priority.HIGH);
        issue.setStatus(IssueStatus.ASSIGNED);

        workOrder = new WorkOrder() {
            @Override public Long getId() { return 20L; }
            @Override public Instant getCreatedAt() { return Instant.now().minus(1, ChronoUnit.HOURS); }
        };
        workOrder.setIssue(issue);
        workOrder.setTechnicianId(2L);
        workOrder.setAssignedBy(3L);
        workOrder.setDueAt(Instant.now().plus(1, ChronoUnit.DAYS));
        workOrder.setStatus(IssueStatus.ASSIGNED);
    }

    private User userWith(Long id, String email, Role role) {
        User u = new User() {
            @Override public Long getId() { return id; }
        };
        u.setEmail(email);
        u.setName(role.name());
        u.setRole(role);
        u.setPhone("9876543210");
        u.setBaseAddress("Poranki, Vijayawada");
        return u;
    }

    @Test
    void updateStatus_otherTechnician_throws403() {
        when(userRepository.findByEmail("tech2@test.com")).thenReturn(Optional.of(userWith(99L, "tech2@test.com", Role.TECHNICIAN)));
        when(workOrderRepository.findById(20L)).thenReturn(Optional.of(workOrder));

        UpdateWorkOrderStatusRequest req = new UpdateWorkOrderStatusRequest();
        req.setStatus(IssueStatus.ACCEPTED);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> technicianService.updateStatus(20L, req, "tech2@test.com"));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void updateStatus_acceptWithIncompleteProfile_throws403() {
        User incompleteTech = userWith(2L, "tech-incomplete@test.com", Role.TECHNICIAN);
        incompleteTech.setPhone("");
        incompleteTech.setBaseAddress(null);
        when(userRepository.findByEmail("tech-incomplete@test.com")).thenReturn(Optional.of(incompleteTech));

        UpdateWorkOrderStatusRequest req = new UpdateWorkOrderStatusRequest();
        req.setStatus(IssueStatus.ACCEPTED);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> technicianService.updateStatus(20L, req, "tech-incomplete@test.com"));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void updateStatus_resolvedViaPatch_throws422() {
        when(userRepository.findByEmail("tech1@test.com")).thenReturn(Optional.of(userWith(2L, "tech1@test.com", Role.TECHNICIAN)));
        when(workOrderRepository.findById(20L)).thenReturn(Optional.of(workOrder));

        UpdateWorkOrderStatusRequest req = new UpdateWorkOrderStatusRequest();
        req.setStatus(IssueStatus.RESOLVED);

        assertThrows(UnprocessableEntityException.class,
                () -> technicianService.updateStatus(20L, req, "tech1@test.com"));
    }

    @Test
    void updateStatus_inspectingToInProgressWithoutBeforePhoto_throws422() {
        workOrder.setStatus(IssueStatus.INSPECTING);
        when(userRepository.findByEmail("tech1@test.com")).thenReturn(Optional.of(userWith(2L, "tech1@test.com", Role.TECHNICIAN)));
        when(workOrderRepository.findById(20L)).thenReturn(Optional.of(workOrder));

        IssueMedia reportOnly = new IssueMedia();
        reportOnly.setMediaType("REPORT");
        when(mediaRepository.findByIssueIdOrderByUploadedAtAsc(10L)).thenReturn(List.of(reportOnly));

        UpdateWorkOrderStatusRequest req = new UpdateWorkOrderStatusRequest();
        req.setStatus(IssueStatus.IN_PROGRESS);

        assertThrows(UnprocessableEntityException.class,
                () -> technicianService.updateStatus(20L, req, "tech1@test.com"));
    }

    @Test
    void updateStatus_skippedTransition_throws409() {
        when(userRepository.findByEmail("tech1@test.com")).thenReturn(Optional.of(userWith(2L, "tech1@test.com", Role.TECHNICIAN)));
        when(workOrderRepository.findById(20L)).thenReturn(Optional.of(workOrder));

        UpdateWorkOrderStatusRequest req = new UpdateWorkOrderStatusRequest();
        req.setStatus(IssueStatus.IN_PROGRESS);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> technicianService.updateStatus(20L, req, "tech1@test.com"));
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
    }

    @Test
    void submitResolution_missingNotesOrPhoto_throws422() {
        workOrder.setStatus(IssueStatus.IN_PROGRESS);
        when(userRepository.findByEmail("tech1@test.com")).thenReturn(Optional.of(userWith(2L, "tech1@test.com", Role.TECHNICIAN)));
        when(workOrderRepository.findById(20L)).thenReturn(Optional.of(workOrder));

        MockMultipartFile emptyFile = new MockMultipartFile("file", "a.jpg", "image/jpeg", new byte[0]);
        assertThrows(UnprocessableEntityException.class,
                () -> technicianService.submitResolution(20L, " ", Instant.now(), emptyFile, "tech1@test.com"));
    }

    @Test
    void fullTechnicianFlow_acceptInspectInProgressResolve_succeeds() {
        when(userRepository.findByEmail("tech1@test.com")).thenReturn(Optional.of(userWith(2L, "tech1@test.com", Role.TECHNICIAN)));
        when(workOrderRepository.findById(20L)).thenReturn(Optional.of(workOrder));
        when(workOrderRepository.save(any(WorkOrder.class))).thenAnswer(inv -> inv.getArgument(0));
        when(issueRepository.save(any(WaterIssue.class))).thenAnswer(inv -> inv.getArgument(0));
        when(resolutionRepository.findByWorkOrderId(20L)).thenReturn(Optional.empty());
        when(resolutionRepository.save(any(Resolution.class))).thenAnswer(inv -> inv.getArgument(0));

        UpdateWorkOrderStatusRequest req = new UpdateWorkOrderStatusRequest();
        req.setStatus(IssueStatus.ACCEPTED);
        WorkOrderDetailResponse accepted = technicianService.updateStatus(20L, req, "tech1@test.com");
        assertEquals("ACCEPTED", accepted.status());

        req.setStatus(IssueStatus.INSPECTING);
        WorkOrderDetailResponse inspecting = technicianService.updateStatus(20L, req, "tech1@test.com");
        assertEquals("INSPECTING", inspecting.status());

        IssueMedia beforeMedia = new IssueMedia();
        beforeMedia.setMediaType("BEFORE_REPAIR");
        beforeMedia.setFileUrl("/api/work-orders/20/evidence/before.jpg");
        when(mediaRepository.findByIssueIdOrderByUploadedAtAsc(10L)).thenReturn(java.util.List.of(beforeMedia));

        req.setStatus(IssueStatus.IN_PROGRESS);
        WorkOrderDetailResponse inProgress = technicianService.updateStatus(20L, req, "tech1@test.com");
        assertEquals("IN_PROGRESS", inProgress.status());

        reset(notificationRepository);
        MockMultipartFile photo = new MockMultipartFile("file", "evidence.jpg", "image/jpeg", new byte[]{1, 2, 3});
        ResolutionResponse submitted = technicianService.submitResolution(
                20L, "Replaced valve", Instant.now(), photo, "tech1@test.com");
        assertEquals("Replaced valve", submitted.repairNotes());
        assertEquals("PENDING_VERIFICATION", submitted.verificationStatus());
        assertEquals(IssueStatus.PENDING_VERIFICATION, workOrder.getStatus());
        assertEquals(IssueStatus.PENDING_VERIFICATION, issue.getStatus());
        // Notifies coordinator (3L) ONLY — never notifies reporter (1L) before coordinator verification
        verify(notificationRepository, times(1)).save(argThat(n -> n.getUserId().equals(3L) && "VERIFICATION_REQUIRED".equals(n.getType())));
        verify(notificationRepository, never()).save(argThat(n -> n.getUserId().equals(1L)));
    }

    @Test
    void getMyWorkOrders_noStatusAndValidStatus_succeeds() {
        when(userRepository.findByEmail("tech1@test.com")).thenReturn(Optional.of(userWith(2L, "tech1@test.com", Role.TECHNICIAN)));
        PageRequest pageable = PageRequest.of(0, 10);
        when(workOrderRepository.findByTechnicianId(2L, pageable)).thenReturn(new PageImpl<>(List.of(workOrder)));
        when(workOrderRepository.findByTechnicianIdAndStatus(2L, IssueStatus.ASSIGNED, pageable)).thenReturn(new PageImpl<>(List.of(workOrder)));

        assertEquals(1, technicianService.getMyWorkOrders("tech1@test.com", null, pageable).getTotalElements());
        assertEquals(1, technicianService.getMyWorkOrders("tech1@test.com", IssueStatus.ASSIGNED, pageable).getTotalElements());
    }
}
