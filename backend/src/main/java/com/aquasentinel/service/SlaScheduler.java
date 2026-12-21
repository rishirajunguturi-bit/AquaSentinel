package com.aquasentinel.service;

import com.aquasentinel.entity.IssueStatus;
import com.aquasentinel.entity.NotificationPriority;
import com.aquasentinel.entity.WorkOrder;
import com.aquasentinel.repository.UserRepository;
import com.aquasentinel.repository.WorkOrderRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Service
public class SlaScheduler {

    private final WorkOrderRepository workOrderRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final Clock clock;

    @Value("${app.sla.due-soon-hours:48}")
    private long dueSoonHours = 48;

    @Value("${app.sla.overdue-urgent-hours:48}")
    private long overdueUrgentHours = 48;

    @Value("${app.sla.urgent-repeat-hours:12}")
    private long urgentRepeatHours = 12;

    public SlaScheduler(
            WorkOrderRepository workOrderRepository,
            UserRepository userRepository,
            NotificationService notificationService,
            Clock clock) {
        this.workOrderRepository = workOrderRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "#{${app.sla.scheduler-minutes:15} * 60000}")
    @Transactional
    public void checkSla() {
        Instant now = clock.instant();
        List<WorkOrder> active = workOrderRepository.findByStatusNot(IssueStatus.RESOLVED);

        for (WorkOrder wo : active) {
            if (wo.getDueAt() == null || wo.getStatus() == IssueStatus.PENDING_VERIFICATION) continue;

            Instant dueAt = wo.getDueAt();
            Instant escalateAt = dueAt.plus(overdueUrgentHours, ChronoUnit.HOURS);
            Instant dueSoonAt = dueAt.minus(dueSoonHours, ChronoUnit.HOURS);
            String issueSuffix = wo.getIssue() != null && wo.getIssue().getId() != null
                    ? " for Issue #" + wo.getIssue().getId()
                    : "";

            if (!now.isBefore(escalateAt) && !wo.isOverdueEscalated()) {
                wo.setOverdueEscalated(true);
                workOrderRepository.save(wo);
                userRepository.findById(wo.getTechnicianId()).ifPresent(tech -> {
                    tech.setAssignmentBlocked(true);
                    userRepository.save(tech);
                });
                String msg = "Work Order #" + wo.getId() + issueSuffix + " is OVERDUE_ESCALATED (" + overdueUrgentHours + "h+ past due). New assignments blocked.";
                notificationService.notifyUser(wo.getTechnicianId(), msg, "SLA_ESCALATION", NotificationPriority.URGENT);
                notificationService.notifyUser(wo.getAssignedBy(), msg, "SLA_ESCALATION", NotificationPriority.URGENT);
            } else if (!now.isBefore(dueAt) && !wo.isOverdueEscalated()) {
                boolean shouldSend = wo.getLastUrgentAlertAt() == null
                        || !now.isBefore(wo.getLastUrgentAlertAt().plus(urgentRepeatHours, ChronoUnit.HOURS));
                if (shouldSend) {
                    wo.setLastUrgentAlertAt(now);
                    workOrderRepository.save(wo);
                    String msg = "Work Order #" + wo.getId() + issueSuffix + " is OVERDUE.";
                    notificationService.notifyUser(wo.getTechnicianId(), msg, "SLA_OVERDUE", NotificationPriority.URGENT);
                    notificationService.notifyUser(wo.getAssignedBy(), msg, "SLA_OVERDUE", NotificationPriority.URGENT);
                }
            } else if (!now.isBefore(dueSoonAt) && now.isBefore(dueAt) && !wo.isDueSoonAlertSent()) {
                wo.setDueSoonAlertSent(true);
                workOrderRepository.save(wo);
                String msg = "Work Order #" + wo.getId() + issueSuffix + " is due within " + dueSoonHours + " hours.";
                notificationService.notifyUser(wo.getTechnicianId(), msg, "SLA_DUE_SOON", NotificationPriority.HIGH);
                notificationService.notifyUser(wo.getAssignedBy(), msg, "SLA_DUE_SOON", NotificationPriority.HIGH);
            }
        }
    }
}
