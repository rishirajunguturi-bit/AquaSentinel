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

    @Value("${app.seed.tech1-password:}")
    private String tech1Password;

    @Value("${app.seed.tech2-password:}")
    private String tech2Password;

    public DataSeeder(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        seedUser("Coordinator One", "coordinator@aquasentinel.local", coordinatorPassword, Role.COORDINATOR);
        seedUser("Technician One", "tech1@aquasentinel.local", tech1Password, Role.TECHNICIAN);
        seedUser("Technician Two", "tech2@aquasentinel.local", tech2Password, Role.TECHNICIAN);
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
