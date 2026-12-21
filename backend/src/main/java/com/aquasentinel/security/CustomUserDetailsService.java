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
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class CustomUserDetailsService implements UserDetailsService {

    private static final long CACHE_TTL_MS = 5_000L;

    private final UserRepository userRepository;
    private final Map<String, CachedUserDetails> cache = new ConcurrentHashMap<>();

    public CustomUserDetailsService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public void evict(String email) {
        if (email != null) {
            cache.remove(email.trim().toLowerCase(Locale.ROOT));
        }
    }

    @Override
    public UserDetails loadUserByUsername(String email) throws UsernameNotFoundException {
        String key = email != null ? email.trim().toLowerCase(Locale.ROOT) : "";
        long now = System.currentTimeMillis();
        CachedUserDetails cached = cache.get(key);
        if (cached != null && now < cached.expiresAtMs()) {
            return cached.userDetails();
        }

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
        UserDetails details = new org.springframework.security.core.userdetails.User(
                user.getEmail(),
                user.getPasswordHash(),
                active,
                true,
                true,
                active,
                authorities
        );
        cache.put(key, new CachedUserDetails(details, now + CACHE_TTL_MS));
        return details;
    }

    private record CachedUserDetails(UserDetails userDetails, long expiresAtMs) {}
}
