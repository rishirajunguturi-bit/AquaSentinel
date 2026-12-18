package com.aquasentinel.controller;

import com.aquasentinel.entity.Notification;
import com.aquasentinel.repository.NotificationRepository;
import com.aquasentinel.service.IssueService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.TestingAuthenticationToken;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class NotificationControllerTest {

    @Mock
    private NotificationRepository notificationRepository;

    @Test
    void markAllAsRead_marksOnlyCallersUnreadNotificationsAndReturnsCount() {
        IssueService stubIssueService = new IssueService(null, null, null, null, null, null, null, null, null) {
            @Override
            public Long getUserIdByEmail(String email) {
                return 7L;
            }
        };
        NotificationController controller = new NotificationController(notificationRepository, stubIssueService);

        Notification n1 = new Notification();
        n1.setUserId(7L);
        n1.setMessage("Issue #1 triaged");
        Notification n2 = new Notification();
        n2.setUserId(7L);
        n2.setMessage("Issue #2 resolved");

        when(notificationRepository.findByUserIdAndIsReadFalse(7L)).thenReturn(List.of(n1, n2));
        when(notificationRepository.saveAll(anyList())).thenAnswer(inv -> inv.getArgument(0));

        ResponseEntity<Map<String, Integer>> response =
                controller.markAllAsRead(new TestingAuthenticationToken("user@test.local", null));

        assertEquals(200, response.getStatusCode().value());
        assertEquals(2, response.getBody().get("updated"));
        assertTrue(n1.isRead());
        assertTrue(n2.isRead());
        verify(notificationRepository).saveAll(List.of(n1, n2));
    }
}
