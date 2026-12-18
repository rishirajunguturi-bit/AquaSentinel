package com.aquasentinel.service;

import com.aquasentinel.entity.Notification;
import com.aquasentinel.entity.NotificationPriority;
import com.aquasentinel.repository.NotificationRepository;
import org.springframework.stereotype.Service;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;

    public NotificationService(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    public void notifyUser(Long userId, String message) {
        notifyUser(userId, message, "INFO", NotificationPriority.NORMAL);
    }

    public void notifyUser(Long userId, String message, String type, NotificationPriority priority) {
        Notification notification = new Notification();
        notification.setUserId(userId);
        notification.setMessage(message);
        notification.setType(type);
        notification.setPriority(priority);
        notification.setRead(false);
        notificationRepository.save(notification);
    }
}
