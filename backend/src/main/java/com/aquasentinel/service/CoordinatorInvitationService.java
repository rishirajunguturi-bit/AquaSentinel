package com.aquasentinel.service;

import com.aquasentinel.dto.*;
import com.aquasentinel.entity.AccountStatus;
import com.aquasentinel.entity.CoordinatorInvitation;
import com.aquasentinel.entity.Role;
import com.aquasentinel.entity.User;
import com.aquasentinel.repository.CoordinatorInvitationRepository;
import com.aquasentinel.repository.UserRepository;
import com.aquasentinel.security.JwtService;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

@Service
public class CoordinatorInvitationService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final CoordinatorInvitationRepository invitationRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final NotificationService notificationService;

    public CoordinatorInvitationService(
            CoordinatorInvitationRepository invitationRepository,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            NotificationService notificationService) {
        this.invitationRepository = invitationRepository;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.notificationService = notificationService;
    }

    @Transactional
    public CoordinatorInvitationResponse createInvite(InviteSubCoordinatorRequest req, String primaryAdminEmail) {
        User admin = requirePrimaryAdmin(primaryAdminEmail);
        String email = req.email().trim().toLowerCase();
        if (userRepository.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with this email already exists");
        }
        if ((req.assignedState() == null || req.assignedState().isBlank())
                && (req.assignedDistrict() == null || req.assignedDistrict().isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Assign at least a state or district to the invitation");
        }

        int hours = req.expiresHours() != null && req.expiresHours() > 0 && req.expiresHours() <= 720
                ? req.expiresHours()
                : 48;

        String rawToken = generateToken();
        CoordinatorInvitation inv = new CoordinatorInvitation();
        inv.setTokenHash(sha256Hex(rawToken));
        inv.setEmail(email);
        inv.setPrefilledName(req.name() != null && !req.name().isBlank() ? req.name().trim() : null);
        inv.setAssignedState(trimOrNull(req.assignedState()));
        inv.setAssignedDistrict(trimOrNull(req.assignedDistrict()));
        inv.setInvitedById(admin.getId());
        inv.setExpiresAt(Instant.now().plus(hours, ChronoUnit.HOURS));
        inv.setRevoked(false);

        CoordinatorInvitation saved = invitationRepository.save(inv);
        return toResponse(saved, rawToken);
    }

    public List<CoordinatorInvitationResponse> listInvites(String primaryAdminEmail) {
        requirePrimaryAdmin(primaryAdminEmail);
        return invitationRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(inv -> toResponse(inv, null))
                .toList();
    }

    @Transactional
    public CoordinatorInvitationResponse revokeInvite(Long inviteId, String primaryAdminEmail) {
        requirePrimaryAdmin(primaryAdminEmail);
        CoordinatorInvitation inv = invitationRepository.findById(inviteId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found"));
        if (inv.getUsedAt() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Invitation has already been accepted");
        }
        inv.setRevoked(true);
        return toResponse(invitationRepository.save(inv), null);
    }

    public Map<String, Object> validatePublicToken(String rawToken) {
        CoordinatorInvitation inv = requireActiveInvitation(rawToken);
        return Map.of(
                "valid", true,
                "email", inv.getEmail(),
                "prefilledName", inv.getPrefilledName() != null ? inv.getPrefilledName() : "",
                "assignedState", inv.getAssignedState() != null ? inv.getAssignedState() : "",
                "assignedDistrict", inv.getAssignedDistrict() != null ? inv.getAssignedDistrict() : "",
                "expiresAt", inv.getExpiresAt()
        );
    }

    @Transactional
    public AuthResponse acceptInvite(AcceptInviteRequest req) {
        CoordinatorInvitation inv = requireActiveInvitation(req.token());
        if (userRepository.existsByEmail(inv.getEmail())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with this email already exists");
        }

        User user = new User();
        user.setName(req.name().trim());
        user.setEmail(inv.getEmail());
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setRole(Role.COORDINATOR);
        user.setPrimaryCoordinator(false);
        user.setAssignedState(inv.getAssignedState());
        user.setAssignedDistrict(inv.getAssignedDistrict());
        user.setPhone(trimOrNull(req.phone()));
        user.setAccountStatus(AccountStatus.ACTIVE);
        user.setViolationCount(0);

        User saved = userRepository.save(user);

        inv.setUsedAt(Instant.now());
        inv.setUsedByUserId(saved.getId());
        invitationRepository.save(inv);

        notificationService.notifyUser(inv.getInvitedById(),
                "Sub-coordinator " + saved.getName() + " (" + saved.getEmail() + ") accepted invitation for region "
                        + formatRegion(saved) + ".");

        String jwt = jwtService.generateToken(saved);
        return new AuthResponse(
                jwt,
                saved.getId(),
                saved.getName(),
                saved.getEmail(),
                saved.getRole().name(),
                saved.isPrimaryCoordinator(),
                saved.getAssignedState(),
                saved.getAssignedDistrict(),
                saved.getAccountStatus().name(),
                saved.getViolationCount(),
                ProfileCompletionHelper.isComplete(saved)
        );
    }

    private CoordinatorInvitation requireActiveInvitation(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invitation token is required");
        }
        CoordinatorInvitation inv = invitationRepository.findByTokenHash(sha256Hex(rawToken.trim()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invalid invitation link"));

        if (inv.isRevoked()) {
            throw new ResponseStatusException(HttpStatus.GONE, "This invitation link has been revoked");
        }
        if (inv.getUsedAt() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This single-use invitation link has already been used");
        }
        if (inv.getExpiresAt().isBefore(Instant.now())) {
            throw new ResponseStatusException(HttpStatus.GONE, "This invitation link has expired");
        }
        return inv;
    }

    private User requirePrimaryAdmin(String email) {
        User admin = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        if (!RegionScopeHelper.isPrimaryCoordinator(admin)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Primary Coordinator (Super Admin) access required");
        }
        return admin;
    }

    private CoordinatorInvitationResponse toResponse(CoordinatorInvitation inv, String rawToken) {
        String status;
        if (inv.getUsedAt() != null) {
            status = "USED";
        } else if (inv.isRevoked()) {
            status = "REVOKED";
        } else if (inv.getExpiresAt().isBefore(Instant.now())) {
            status = "EXPIRED";
        } else {
            status = "PENDING";
        }
        return new CoordinatorInvitationResponse(
                inv.getId(),
                inv.getEmail(),
                inv.getPrefilledName(),
                inv.getAssignedState(),
                inv.getAssignedDistrict(),
                inv.getCreatedAt(),
                inv.getExpiresAt(),
                inv.getUsedAt(),
                inv.isRevoked(),
                status,
                rawToken,
                rawToken != null ? "/coordinator/invite?token=" + rawToken : null
        );
    }

    private static String generateToken() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static String sha256Hex(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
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
