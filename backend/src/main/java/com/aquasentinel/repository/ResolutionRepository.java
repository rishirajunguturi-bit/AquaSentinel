package com.aquasentinel.repository;

import com.aquasentinel.entity.Resolution;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ResolutionRepository extends JpaRepository<Resolution, Long> {
    Optional<Resolution> findByWorkOrderId(Long workOrderId);
}
