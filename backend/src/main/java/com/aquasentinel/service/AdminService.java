package com.aquasentinel.service;

import com.aquasentinel.dto.*;
import com.aquasentinel.entity.*;
import com.aquasentinel.repository.*;
import com.aquasentinel.security.CustomUserDetailsService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Super Admin operations restricted exclusively to the Primary Coordinator.
 */
@Service
public class AdminService {

    private final UserRepository userRepository;
    private final UserWarningRepository warningRepository;
    private final WorkOrderRepository workOrderRepository;
    private final WaterIssueRepository issueRepository;
    private final NotificationRepository notificationRepository;
    private final PasswordEncoder passwordEncoder;
    private final NotificationService notificationService;
    @Autowired(required = false)
    private CustomUserDetailsService userDetailsService;

    public AdminService(
            UserRepository userRepository,
            UserWarningRepository warningRepository,
            WorkOrderRepository workOrderRepository,
            WaterIssueRepository issueRepository,
            NotificationRepository notificationRepository,
            PasswordEncoder passwordEncoder,
            NotificationService notificationService) {
        this.userRepository = userRepository;
        this.warningRepository = warningRepository;
        this.workOrderRepository = workOrderRepository;
        this.issueRepository = issueRepository;
        this.notificationRepository = notificationRepository;
        this.passwordEncoder = passwordEncoder;
        this.notificationService = notificationService;
    }

    public List<AdminUserResponse> listUsers(Role role, AccountStatus status, String q, String adminEmail) {
        requirePrimaryAdmin(adminEmail);
        String needle = q != null && !q.isBlank() ? q.trim().toLowerCase() : null;

        List<User> matched = userRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(u -> role == null || u.getRole() == role)
                .filter(u -> status == null || u.getAccountStatus() == status)
                .filter(u -> {
                    if (needle == null) return true;
                    String haystack = (u.getName() + " " + u.getEmail() + " "
                            + (u.getAssignedDistrict() != null ? u.getAssignedDistrict() : "") + " "
                            + (u.getAssignedState() != null ? u.getAssignedState() : "") + " "
                            + (u.getBaseAddress() != null ? u.getBaseAddress() : "")).toLowerCase();
                    return haystack.contains(needle);
                })
                .toList();

        List<Long> userIds = matched.stream().map(User::getId).toList();
        Map<Long, List<UserWarningResponse>> warningsByUserId = userIds.isEmpty()
                ? Map.of()
                : warningRepository.findByUserIdInOrderByCreatedAtDesc(userIds).stream()
                        .map(AdminService::toWarningResponse)
                        .collect(Collectors.groupingBy(UserWarningResponse::userId));

        return matched.stream()
                .map(u -> toAdminUserResponse(u, warningsByUserId.getOrDefault(u.getId(), List.of())))
                .toList();
    }

    public List<UserWarningResponse> getUserWarnings(Long userId, String adminEmail) {
        requirePrimaryAdmin(adminEmail);
        userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        return warningRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(AdminService::toWarningResponse)
                .toList();
    }

    @Transactional
    public AdminUserResponse createSubCoordinator(CreateSubCoordinatorRequest req, String adminEmail) {
        User admin = requirePrimaryAdmin(adminEmail);
        String email = req.email().trim().toLowerCase();
        if (userRepository.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }
        if (isBlank(req.assignedState()) && isBlank(req.assignedDistrict())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Sub-coordinators must be assigned to at least a state or district");
        }

        User user = new User();
        user.setName(req.name().trim());
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setRole(Role.COORDINATOR);
        user.setPrimaryCoordinator(false);
        user.setAssignedState(trimOrNull(req.assignedState()));
        user.setAssignedDistrict(trimOrNull(req.assignedDistrict()));
        user.setPhone(trimOrNull(req.phone()));
        user.setAccountStatus(AccountStatus.ACTIVE);
        user.setViolationCount(0);

        User saved = userRepository.save(user);
        notificationService.notifyUser(saved.getId(),
                "Your Sub-Coordinator account was created by " + admin.getName() + " for region: " + formatRegion(saved));
        return toAdminUserResponse(saved);
    }

    @Transactional
    public AdminUserResponse updateSubCoordinatorRegion(Long userId, UpdateRegionRequest req, String adminEmail) {
        requirePrimaryAdmin(adminEmail);
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        if (target.getRole() != Role.COORDINATOR || target.isPrimaryCoordinator()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Target user is not a Sub-Coordinator");
        }
        if (isBlank(req.assignedState()) && isBlank(req.assignedDistrict())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Assign at least a state or district to this Sub-Coordinator");
        }

        target.setAssignedState(trimOrNull(req.assignedState()));
        target.setAssignedDistrict(trimOrNull(req.assignedDistrict()));
        User saved = userRepository.save(target);
        notificationService.notifyUser(saved.getId(),
                "Your assigned coordinator region was updated to: " + formatRegion(saved));
        return toAdminUserResponse(saved);
    }

    @Transactional
    public AdminUserResponse updateAccountStatus(Long userId, ModerationStatusRequest req, String adminEmail) {
        User admin = requirePrimaryAdmin(adminEmail);
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        if (target.getId().equals(admin.getId()) || target.isPrimaryCoordinator()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cannot suspend or ban the Primary Coordinator");
        }

        target.setAccountStatus(req.accountStatus());
        target.setStatusReason(trimOrNull(req.reason()));
        if (req.accountStatus() == AccountStatus.BANNED) {
            target.setBannedAt(Instant.now());
        } else if (req.accountStatus() == AccountStatus.ACTIVE) {
            target.setBannedAt(null);
        }

        User saved = userRepository.save(target);
        if (userDetailsService != null) {
            userDetailsService.evict(saved.getEmail());
        }
        String notice = switch (req.accountStatus()) {
            case BANNED -> "Your AquaSentinel account was permanently banned by the Primary Coordinator."
                    + (saved.getStatusReason() != null ? " Reason: " + saved.getStatusReason() : "");
            case SUSPENDED -> "Your AquaSentinel account was suspended by the Primary Coordinator."
                    + (saved.getStatusReason() != null ? " Reason: " + saved.getStatusReason() : "");
            case ACTIVE -> "Your AquaSentinel account access has been restored by the Primary Coordinator.";
        };
        notificationService.notifyUser(saved.getId(), notice,
                "ACCOUNT_" + req.accountStatus().name(),
                req.accountStatus() == AccountStatus.ACTIVE ? NotificationPriority.NORMAL : NotificationPriority.URGENT);

        return toAdminUserResponse(saved);
    }

    @Transactional
    public void deleteUser(Long userId, String adminEmail) {
        User admin = requirePrimaryAdmin(adminEmail);
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        if (target.getId().equals(admin.getId()) || target.isPrimaryCoordinator()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cannot delete the Primary Coordinator account");
        }

        if (target.getRole() == Role.TECHNICIAN) {
            List<WorkOrder> openWorkOrders = workOrderRepository.findByStatusNot(IssueStatus.RESOLVED).stream()
                    .filter(wo -> target.getId().equals(wo.getTechnicianId()))
                    .toList();
            for (WorkOrder wo : openWorkOrders) {
                WaterIssue issue = wo.getIssue();
                workOrderRepository.delete(wo);
                if (issue != null && issue.getStatus() != IssueStatus.RESOLVED && issue.getStatus() != IssueStatus.DUPLICATE) {
                    issue.setStatus(IssueStatus.TRIAGED);
                    issueRepository.save(issue);
                }
            }
        }

        notificationRepository.deleteByUserId(target.getId());
        userRepository.delete(target);
        if (userDetailsService != null) {
            userDetailsService.evict(target.getEmail());
        }
    }

    private AdminUserResponse toAdminUserResponse(User u) {
        List<UserWarningResponse> warnings = warningRepository.findByUserIdOrderByCreatedAtDesc(u.getId()).stream()
                .map(AdminService::toWarningResponse)
                .toList();
        return toAdminUserResponse(u, warnings);
    }

    private AdminUserResponse toAdminUserResponse(User u, List<UserWarningResponse> warnings) {
        return new AdminUserResponse(
                u.getId(),
                u.getName(),
                u.getEmail(),
                u.getRole().name(),
                u.isPrimaryCoordinator(),
                u.getAssignedState(),
                u.getAssignedDistrict(),
                u.getAccountStatus().name(),
                u.getStatusReason(),
                u.getViolationCount(),
                u.getBannedAt(),
                u.getPhone(),
                u.getBaseAddress(),
                u.isAssignmentBlocked(),
                u.getCreatedAt(),
                warnings
        );
    }

    public static UserWarningResponse toWarningResponse(UserWarning w) {
        return new UserWarningResponse(
                w.getId(),
                w.getUserId(),
                w.getIssueId(),
                w.getIssuedById(),
                w.getStrikeNumber(),
                w.getWarningLevel(),
                w.getReason(),
                w.getMlVerificationStatus(),
                w.getMlLeakProbability(),
                w.getCreatedAt()
        );
    }

    private User requirePrimaryAdmin(String email) {
        User admin = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        if (!RegionScopeHelper.isPrimaryCoordinator(admin)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Primary Coordinator (Super Admin) access required");
        }
        return admin;
    }

    private static boolean isBlank(String v) {
        return v == null || v.isBlank();
    }

    private static String trimOrNull(String v) {
        return v != null && !v.isBlank() ? v.trim() : null;
    }

    private static String formatRegion(User u) {
        if (u.getAssignedDistrict() != null && u.getAssignedState() != null) {
            return u.getAssignedDistrict() + ", " + u.getAssignedState();
        }
        return u.getAssignedDistrict() != null ? u.getAssignedDistrict() : u.getAssignedState();
    }
}
