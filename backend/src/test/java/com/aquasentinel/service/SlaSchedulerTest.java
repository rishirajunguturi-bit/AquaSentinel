package com.aquasentinel.service;

import com.aquasentinel.entity.*;
import com.aquasentinel.repository.NotificationRepository;
import com.aquasentinel.repository.UserRepository;
import com.aquasentinel.repository.WorkOrderRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SlaSchedulerTest {

    @Mock private WorkOrderRepository workOrderRepository;
    @Mock private UserRepository userRepository;
    @Mock private NotificationRepository notificationRepository;

    private WorkOrder activeWorkOrder(Instant dueAt) {
        WorkOrder wo = new WorkOrder() {
            @Override public Long getId() { return 1L; }
        };
        wo.setTechnicianId(2L);
        wo.setAssignedBy(3L);
        wo.setDueAt(dueAt);
        wo.setStatus(IssueStatus.ASSIGNED);
        return wo;
    }

    @Test
    void slaStages_48hBefore_due_12hLater_49hAfter_noDuplicates() {
        Instant dueAt = Instant.parse("2026-12-20T12:00:00Z");
        WorkOrder wo = activeWorkOrder(dueAt);
        User tech = new User();
        tech.setRole(Role.TECHNICIAN);

        when(workOrderRepository.findByStatusNot(IssueStatus.RESOLVED)).thenReturn(List.of(wo));
        when(userRepository.findById(2L)).thenReturn(Optional.of(tech));

        NotificationService ns = new NotificationService(notificationRepository);

        // 1. 48 hours before dueAt -> sends HIGH due-soon alert once
        SlaScheduler s1 = new SlaScheduler(workOrderRepository, userRepository, ns,
                Clock.fixed(dueAt.minus(47, ChronoUnit.HOURS), ZoneOffset.UTC));
        s1.checkSla();
        assertTrue(wo.isDueSoonAlertSent());
        verify(notificationRepository, times(2)).save(any(Notification.class));

        // Running again does not duplicate due-soon alert
        s1.checkSla();
        verify(notificationRepository, times(2)).save(any(Notification.class));

        // 2. Just after dueAt -> sends URGENT overdue alert
        SlaScheduler s2 = new SlaScheduler(workOrderRepository, userRepository, ns,
                Clock.fixed(dueAt.plus(1, ChronoUnit.HOURS), ZoneOffset.UTC));
        s2.checkSla();
        verify(notificationRepository, times(4)).save(any(Notification.class));

        // 3. 12 hours later -> sends another URGENT overdue alert
        SlaScheduler s3 = new SlaScheduler(workOrderRepository, userRepository, ns,
                Clock.fixed(dueAt.plus(13, ChronoUnit.HOURS), ZoneOffset.UTC));
        s3.checkSla();
        verify(notificationRepository, times(6)).save(any(Notification.class));

        // 4. 49 hours after dueAt -> escalates and blocks technician
        SlaScheduler s4 = new SlaScheduler(workOrderRepository, userRepository, ns,
                Clock.fixed(dueAt.plus(49, ChronoUnit.HOURS), ZoneOffset.UTC));
        s4.checkSla();
        assertTrue(wo.isOverdueEscalated());
        assertTrue(tech.isAssignmentBlocked());
        verify(notificationRepository, times(8)).save(any(Notification.class));
    }
}
