package com.aquasentinel.repository;

import com.aquasentinel.entity.CoordinatorInvitation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CoordinatorInvitationRepository extends JpaRepository<CoordinatorInvitation, Long> {
    Optional<CoordinatorInvitation> findByTokenHash(String tokenHash);
    List<CoordinatorInvitation> findAllByOrderByCreatedAtDesc();
}
