package com.aquasentinel.controller;

import com.aquasentinel.config.SecurityConfig;
import com.aquasentinel.entity.AccountStatus;
import com.aquasentinel.entity.Role;
import com.aquasentinel.entity.User;
import com.aquasentinel.repository.UserRepository;
import com.aquasentinel.security.CustomUserDetailsService;
import com.aquasentinel.security.JwtAuthenticationFilter;
import com.aquasentinel.security.JwtService;
import com.aquasentinel.service.AdminService;
import com.aquasentinel.service.CoordinatorInvitationService;
import com.aquasentinel.service.NotificationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Optional;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(
        controllers = {AdminController.class, AuthController.class},
        properties = {
                "app.jwt.secret=test-jwt-secret-must-be-at-least-32-chars",
                "app.jwt.expiration-ms=86400000",
                "app.cors.allowed-origin=http://localhost:5173"
        }
)
@Import({
        SecurityConfig.class,
        JwtAuthenticationFilter.class,
        JwtService.class,
        CustomUserDetailsService.class,
        NotificationService.class,
        AdminService.class,
        CoordinatorInvitationService.class
})
class AdminControllerSecurityTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private JwtService jwtService;
    @Autowired private PasswordEncoder passwordEncoder;

    @MockitoBean private UserRepository userRepository;
    @MockitoBean private com.aquasentinel.repository.UserWarningRepository userWarningRepository;
    @MockitoBean private com.aquasentinel.repository.WorkOrderRepository workOrderRepository;
    @MockitoBean private com.aquasentinel.repository.WaterIssueRepository waterIssueRepository;
    @MockitoBean private com.aquasentinel.repository.NotificationRepository notificationRepository;
    @MockitoBean private com.aquasentinel.repository.CoordinatorInvitationRepository invitationRepository;
    @MockitoBean private com.aquasentinel.repository.PasswordResetTokenRepository passwordResetTokenRepository;

    private String primaryToken;
    private String subCoordinatorToken;
    private String reporterToken;
    private String bannedReporterToken;

    @BeforeEach
    void setUp() {
        User primary = new User();
        ReflectionTestUtils.setField(primary, "id", 1L);
        primary.setName("Primary Admin");
        primary.setEmail("primary@test.local");
        primary.setPasswordHash(passwordEncoder.encode("secret123"));
        primary.setRole(Role.COORDINATOR);
        primary.setPrimaryCoordinator(true);
        primary.setAccountStatus(AccountStatus.ACTIVE);

        User sub = new User();
        ReflectionTestUtils.setField(sub, "id", 2L);
        sub.setName("Sub Coordinator");
        sub.setEmail("sub@test.local");
        sub.setPasswordHash(passwordEncoder.encode("secret123"));
        sub.setRole(Role.COORDINATOR);
        sub.setPrimaryCoordinator(false);
        sub.setAssignedState("Andhra Pradesh");
        sub.setAssignedDistrict("Guntur");
        sub.setAccountStatus(AccountStatus.ACTIVE);

        User reporter = new User();
        ReflectionTestUtils.setField(reporter, "id", 3L);
        reporter.setName("Citizen Reporter");
        reporter.setEmail("reporter@test.local");
        reporter.setPasswordHash(passwordEncoder.encode("secret123"));
        reporter.setRole(Role.REPORTER);
        reporter.setAccountStatus(AccountStatus.ACTIVE);

        User banned = new User();
        ReflectionTestUtils.setField(banned, "id", 4L);
        banned.setName("Banned Reporter");
        banned.setEmail("banned@test.local");
        banned.setPasswordHash(passwordEncoder.encode("secret123"));
        banned.setRole(Role.REPORTER);
        banned.setAccountStatus(AccountStatus.BANNED);

        when(userRepository.findByEmail("primary@test.local")).thenReturn(Optional.of(primary));
        when(userRepository.findByEmail("sub@test.local")).thenReturn(Optional.of(sub));
        when(userRepository.findByEmail("reporter@test.local")).thenReturn(Optional.of(reporter));
        when(userRepository.findByEmail("banned@test.local")).thenReturn(Optional.of(banned));
        when(userRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(primary, sub, reporter, banned));

        primaryToken = "Bearer " + jwtService.generateToken(primary);
        subCoordinatorToken = "Bearer " + jwtService.generateToken(sub);
        reporterToken = "Bearer " + jwtService.generateToken(reporter);
        bannedReporterToken = "Bearer " + jwtService.generateToken(banned);
    }

    @Test
    void adminEndpointsEnforcePrimaryCoordinatorOnly() throws Exception {
        mockMvc.perform(get("/api/admin/users").header("Authorization", primaryToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(4));

        mockMvc.perform(get("/api/admin/users").header("Authorization", subCoordinatorToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/users").header("Authorization", reporterToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/admin/sub-coordinators/invite")
                        .header("Authorization", subCoordinatorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"new@test.local\",\"assignedDistrict\":\"Guntur\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void publicRegisterRejectsCoordinatorRole() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Fake Coord\",\"email\":\"x@test.local\",\"password\":\"secret123\",\"role\":\"COORDINATOR\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void unifiedLoginAuthenticatesAllRolesWithoutRoleParamAndSupportsForgotPassword() throws Exception {
        // Unified login works for Primary Coordinator without passing role in body
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"primary@test.local\",\"password\":\"secret123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("COORDINATOR"))
                .andExpect(jsonPath("$.primaryCoordinator").value(true));

        // Unified login works for Sub-Coordinator and Reporter too
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"sub@test.local\",\"password\":\"secret123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("COORDINATOR"))
                .andExpect(jsonPath("$.primaryCoordinator").value(false))
                .andExpect(jsonPath("$.assignedDistrict").value("Guntur"));

        mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"reporter@test.local\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").exists());
    }

    @Test
    void bannedUserExistingJwtIsBlockedImmediately() throws Exception {
        mockMvc.perform(get("/api/auth/coordinator-invite/validate").param("token", "missing"))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/admin/users").header("Authorization", bannedReporterToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Your account is suspended or banned."));
    }
}
