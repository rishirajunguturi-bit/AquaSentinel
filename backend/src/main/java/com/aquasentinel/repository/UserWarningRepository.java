package com.aquasentinel.repository;

import com.aquasentinel.entity.UserWarning;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface UserWarningRepository extends JpaRepository<UserWarning, Long> {
    List<UserWarning> findByUserIdOrderByCreatedAtDesc(Long userId);
    boolean existsByIssueId(Long issueId);
}
