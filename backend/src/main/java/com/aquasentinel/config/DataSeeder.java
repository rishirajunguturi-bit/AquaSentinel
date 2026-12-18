package com.aquasentinel.config;

import com.aquasentinel.entity.AccountStatus;
import com.aquasentinel.entity.Role;
import com.aquasentinel.entity.User;
import com.aquasentinel.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class DataSeeder implements CommandLineRunner {

    private static final String PRIMARY_COORDINATOR_EMAIL = "coordinator@aquasentinel.local";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.seed.coordinator-password:}")
    private String coordinatorPassword;

    public DataSeeder(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        seedPrimaryCoordinator("Coordinator One", PRIMARY_COORDINATOR_EMAIL, coordinatorPassword);
        ensurePrimaryCoordinatorExistsAndDefaults();
    }

    private void seedPrimaryCoordinator(String name, String email, String rawPassword) {
        userRepository.findByEmail(email).ifPresentOrElse(existing -> {
            if (!existing.isPrimaryCoordinator()) {
                existing.setPrimaryCoordinator(true);
                userRepository.save(existing);
            }
        }, () -> {
            if (rawPassword == null || rawPassword.isBlank()) {
                return;
            }
            User user = new User();
            user.setName(name);
            user.setEmail(email);
            user.setPasswordHash(passwordEncoder.encode(rawPassword));
            user.setRole(Role.COORDINATOR);
            user.setPrimaryCoordinator(true);
            user.setAccountStatus(AccountStatus.ACTIVE);
            user.setViolationCount(0);
            userRepository.save(user);
        });
    }

    private void ensurePrimaryCoordinatorExistsAndDefaults() {
        List<User> all = userRepository.findAll();
        boolean hasPrimary = all.stream().anyMatch(u -> u.getRole() == Role.COORDINATOR && u.isPrimaryCoordinator());
        for (User u : all) {
            boolean dirty = false;
            if (!hasPrimary && u.getRole() == Role.COORDINATOR) {
                u.setPrimaryCoordinator(true);
                hasPrimary = true;
                dirty = true;
            }
            if (dirty) {
                userRepository.save(u);
            }
        }
    }
}
