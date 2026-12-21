package com.aquasentinel.controller;

import com.aquasentinel.dto.NotificationResponse;
import com.aquasentinel.entity.Notification;
import com.aquasentinel.entity.WorkOrder;
import com.aquasentinel.repository.NotificationRepository;
import com.aquasentinel.repository.WorkOrderRepository;
import com.aquasentinel.service.IssueService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private static final Pattern ISSUE_PATTERN = Pattern.compile("\\bIssue\\s+#(\\d+)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern WORK_ORDER_PATTERN = Pattern.compile("\\bWork\\s+Order\\s+#(\\d+)\\b", Pattern.CASE_INSENSITIVE);

    private final NotificationRepository notificationRepository;
    private final IssueService issueService;
    private WorkOrderRepository workOrderRepository;

    public NotificationController(NotificationRepository notificationRepository, IssueService issueService) {
        this.notificationRepository = notificationRepository;
        this.issueService = issueService;
    }

    @Autowired(required = false)
    public void setWorkOrderRepository(WorkOrderRepository workOrderRepository) {
        this.workOrderRepository = workOrderRepository;
    }

    @GetMapping
    public ResponseEntity<List<NotificationResponse>> getMyNotifications(Authentication authentication) {
        Long userId = issueService.getUserIdByEmail(authentication.getName());
        List<Notification> list = notificationRepository.findByUserIdOrderByCreatedAtDesc(userId);
        Map<Long, Long> workOrderToIssueCache = new HashMap<>();

        List<NotificationResponse> result = list.stream()
                .map(n -> toResponse(n, workOrderToIssueCache))
                .toList();
        return ResponseEntity.ok(result);
    }

    private NotificationResponse toResponse(Notification n, Map<Long, Long> woCache) {
        Long issueId = extractId(ISSUE_PATTERN, n.getMessage());
        Long workOrderId = extractId(WORK_ORDER_PATTERN, n.getMessage());

        if (issueId == null && workOrderId != null && workOrderRepository != null) {
            issueId = woCache.computeIfAbsent(workOrderId, id ->
                    workOrderRepository.findById(id)
                            .map(WorkOrder::getIssue)
                            .map(i -> i != null ? i.getId() : null)
                            .orElse(null)
            );
        }

        return new NotificationResponse(
                n.getId(),
                n.getUserId(),
                n.getMessage(),
                n.isRead(),
                n.getType(),
                n.getPriority(),
                n.getCreatedAt(),
                n.getUpdatedAt(),
                issueId,
                workOrderId
        );
    }

    private Long extractId(Pattern pattern, String message) {
        if (message == null) return null;
        Matcher m = pattern.matcher(message);
        if (!m.find()) return null;
        try {
            return Long.parseLong(m.group(1));
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    @PatchMapping("/{id}/read")
    public ResponseEntity<Notification> markAsRead(
            @PathVariable Long id,
            Authentication authentication) {
        Long userId = issueService.getUserIdByEmail(authentication.getName());
        Notification notification = notificationRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification not found"));

        if (!notification.getUserId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this notification");
        }

        notification.setRead(true);
        return ResponseEntity.ok(notificationRepository.save(notification));
    }

    @PatchMapping("/read-all")
    public ResponseEntity<Map<String, Integer>> markAllAsRead(Authentication authentication) {
        Long userId = issueService.getUserIdByEmail(authentication.getName());
        List<Notification> unread = notificationRepository.findByUserIdAndIsReadFalse(userId);
        for (Notification notification : unread) {
            notification.setRead(true);
        }
        notificationRepository.saveAll(unread);
        return ResponseEntity.ok(Map.of("updated", unread.size()));
    }
}
