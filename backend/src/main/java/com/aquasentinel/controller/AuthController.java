package com.aquasentinel.controller;

import com.aquasentinel.dto.AcceptInviteRequest;
import com.aquasentinel.dto.AuthResponse;
import com.aquasentinel.dto.ForgotPasswordRequest;
import com.aquasentinel.dto.LoginRequest;
import com.aquasentinel.dto.RegisterRequest;
import com.aquasentinel.dto.ResetPasswordRequest;
import com.aquasentinel.entity.AccountStatus;
import com.aquasentinel.entity.PasswordResetToken;
import com.aquasentinel.entity.Role;
import com.aquasentinel.entity.User;
import com.aquasentinel.repository.PasswordResetTokenRepository;
import com.aquasentinel.repository.UserRepository;
import com.aquasentinel.security.JwtService;
import com.aquasentinel.service.CoordinatorInvitationService;
import com.aquasentinel.service.ProfileCompletionHelper;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;
    private CoordinatorInvitationService invitationService;
    private PasswordResetTokenRepository passwordResetTokenRepository;
    @Autowired(required = false)
    private com.aquasentinel.security.CustomUserDetailsService userDetailsService;

    public AuthController(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            AuthenticationManager authenticationManager) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.authenticationManager = authenticationManager;
    }

    public AuthController(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            AuthenticationManager authenticationManager,
            CoordinatorInvitationService invitationService) {
        this(userRepository, passwordEncoder, jwtService, authenticationManager);
        this.invitationService = invitationService;
    }

    @Autowired
    public AuthController(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            AuthenticationManager authenticationManager,
            @Autowired(required = false) CoordinatorInvitationService invitationService,
            @Autowired(required = false) PasswordResetTokenRepository passwordResetTokenRepository) {
        this(userRepository, passwordEncoder, jwtService, authenticationManager, invitationService);
        this.passwordResetTokenRepository = passwordResetTokenRepository;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        if (userRepository.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }

        Role requestedRole = request.getRole();
        if (requestedRole == Role.COORDINATOR) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Coordinator accounts can only be created via single-use Primary Coordinator invitation");
        }

        User user = new User();
        user.setName(request.getName().trim());
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        user.setRole(requestedRole);
        user.setPrimaryCoordinator(false);
        user.setAccountStatus(AccountStatus.ACTIVE);
        user.setViolationCount(0);

        User saved = userRepository.save(user);
        return ResponseEntity.status(HttpStatus.CREATED).body(toAuthResponse(saved));
    }

    /**
     * Unified authentication endpoint: identifies the user by database role when role is omitted,
     * and preserves strict role-matching when an explicit role is supplied by legacy clients.
     */
    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        User user = userRepository.findByEmail(request.getEmail().trim())
                .orElseThrow(() -> new BadCredentialsException("Invalid email or password"));

        assertAccountActive(user);

        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(user.getEmail(), request.getPassword())
        );

        if (request.getRole() != null && user.getRole() != request.getRole()) {
            throw new BadCredentialsException("Invalid email or password");
        }

        return ResponseEntity.ok(toAuthResponse(user));
    }

    @PostMapping("/coordinator/login")
    public ResponseEntity<AuthResponse> coordinatorLogin(@Valid @RequestBody LoginRequest request) {
        User user = userRepository.findByEmail(request.getEmail().trim())
                .orElseThrow(() -> new BadCredentialsException("Invalid email or password"));

        assertAccountActive(user);

        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(user.getEmail(), request.getPassword())
        );

        if (user.getRole() != Role.COORDINATOR) {
            throw new BadCredentialsException("Invalid email or password");
        }

        return ResponseEntity.ok(toAuthResponse(user));
    }

    @PostMapping("/forgot-password")
    @Transactional
    public ResponseEntity<Map<String, String>> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        if (passwordResetTokenRepository == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Password reset service unavailable");
        }
        String email = request.email().trim().toLowerCase();
        userRepository.findByEmail(email).ifPresent(user -> {
            if (user.getAccountStatus() != AccountStatus.ACTIVE) {
                return;
            }
            Instant now = Instant.now();
            passwordResetTokenRepository.findByUserIdAndUsedAtIsNull(user.getId())
                    .forEach(existing -> {
                        existing.setUsedAt(now);
                        passwordResetTokenRepository.save(existing);
                    });

            byte[] randomBytes = new byte[24];
            SECURE_RANDOM.nextBytes(randomBytes);
            String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);

            PasswordResetToken resetToken = new PasswordResetToken();
            resetToken.setUserId(user.getId());
            resetToken.setTokenHash(CoordinatorInvitationService.sha256Hex(rawToken));
            resetToken.setExpiresAt(now.plus(30, ChronoUnit.MINUTES));
            passwordResetTokenRepository.save(resetToken);

            log.info("Password reset token generated for {} (expires in 30m): {}", user.getEmail(), rawToken);
        });

        return ResponseEntity.ok(Map.of(
                "message",
                "If an active account exists for that email, a single-use password reset token has been generated."
        ));
    }

    @PostMapping("/reset-password")
    @Transactional
    public ResponseEntity<Map<String, String>> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        if (passwordResetTokenRepository == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Password reset service unavailable");
        }
        String hash = CoordinatorInvitationService.sha256Hex(request.token().trim());
        PasswordResetToken resetToken = passwordResetTokenRepository.findByTokenHash(hash)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid or unknown reset token"));

        if (resetToken.getUsedAt() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This reset token has already been used");
        }
        if (resetToken.getExpiresAt().isBefore(Instant.now())) {
            throw new ResponseStatusException(HttpStatus.GONE, "This reset token has expired");
        }

        User user = userRepository.findById(resetToken.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found"));
        assertAccountActive(user);

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        if (userDetailsService != null) {
            userDetailsService.evict(user.getEmail());
        }

        resetToken.setUsedAt(Instant.now());
        passwordResetTokenRepository.save(resetToken);

        return ResponseEntity.ok(Map.of("message", "Password updated successfully. You can now sign in."));
    }

    @GetMapping("/coordinator-invite/validate")
    public ResponseEntity<Map<String, Object>> validateCoordinatorInvite(@RequestParam String token) {
        if (invitationService == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Invitation service unavailable");
        }
        return ResponseEntity.ok(invitationService.validatePublicToken(token));
    }

    @PostMapping("/coordinator-invite/accept")
    public ResponseEntity<AuthResponse> acceptCoordinatorInvite(@Valid @RequestBody AcceptInviteRequest request) {
        if (invitationService == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Invitation service unavailable");
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(invitationService.acceptInvite(request));
    }

    private void assertAccountActive(User user) {
        if (user.getAccountStatus() == AccountStatus.BANNED) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Your account has been permanently banned."
                            + (user.getStatusReason() != null ? " Reason: " + user.getStatusReason() : ""));
        }
        if (user.getAccountStatus() == AccountStatus.SUSPENDED) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Your account is currently suspended."
                            + (user.getStatusReason() != null ? " Reason: " + user.getStatusReason() : ""));
        }
    }

    private AuthResponse toAuthResponse(User user) {
        String token = jwtService.generateToken(user);
        return new AuthResponse(
                token,
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole().name(),
                user.isPrimaryCoordinator(),
                user.getAssignedState(),
                user.getAssignedDistrict(),
                user.getAccountStatus().name(),
                user.getViolationCount(),
                ProfileCompletionHelper.isComplete(user)
        );
    }
}
