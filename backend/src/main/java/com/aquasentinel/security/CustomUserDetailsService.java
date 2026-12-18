package com.aquasentinel.security;

import com.aquasentinel.entity.AccountStatus;
import com.aquasentinel.entity.Role;
import com.aquasentinel.entity.User;
import com.aquasentinel.repository.UserRepository;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
public class CustomUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;

    public CustomUserDetailsService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public UserDetails loadUserByUsername(String email) throws UsernameNotFoundException {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));

        List<GrantedAuthority> authorities = new ArrayList<>();
        authorities.add(new SimpleGrantedAuthority("ROLE_" + user.getRole().name()));
        if (user.getRole() == Role.COORDINATOR) {
            if (user.isPrimaryCoordinator()) {
                authorities.add(new SimpleGrantedAuthority("ROLE_PRIMARY_COORDINATOR"));
            } else {
                authorities.add(new SimpleGrantedAuthority("ROLE_SUB_COORDINATOR"));
            }
        }

        boolean active = user.getAccountStatus() == AccountStatus.ACTIVE;
        return new org.springframework.security.core.userdetails.User(
                user.getEmail(),
                user.getPasswordHash(),
                active,
                true,
                true,
                active,
                authorities
        );
    }
}
