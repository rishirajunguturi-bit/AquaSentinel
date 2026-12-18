package com.aquasentinel.controller;

import com.aquasentinel.entity.Notification;
import com.aquasentinel.repository.NotificationRepository;
import com.aquasentinel.service.IssueService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationRepository notificationRepository;
    private final IssueService issueService;

    public NotificationController(NotificationRepository notificationRepository, IssueService issueService) {
        this.notificationRepository = notificationRepository;
        this.issueService = issueService;
    }

    @GetMapping
    public ResponseEntity<List<Notification>> getMyNotifications(Authentication authentication) {
        Long userId = issueService.getUserIdByEmail(authentication.getName());
        return ResponseEntity.ok(notificationRepository.findByUserIdOrderByCreatedAtDesc(userId));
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
