package com.aquasentinel.config;

import com.aquasentinel.entity.Role;
import com.aquasentinel.entity.User;
import com.aquasentinel.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class DataSeeder implements CommandLineRunner {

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
        seedUser("Coordinator One", "coordinator@aquasentinel.local", coordinatorPassword, Role.COORDINATOR);
    }

    private void seedUser(String name, String email, String rawPassword, Role role) {
        if (rawPassword == null || rawPassword.isBlank()) {
            return;
        }
        if (userRepository.existsByEmail(email)) {
            return;
        }
        User user = new User();
        user.setName(name);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(rawPassword));
        user.setRole(role);
        userRepository.save(user);
    }
}
