package com.aquasentinel.repository;

import com.aquasentinel.entity.Feedback;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface FeedbackRepository extends JpaRepository<Feedback, Long> {
    boolean existsByIssueIdAndCycle(Long issueId, int cycle);
    Optional<Feedback> findByIssueIdAndCycle(Long issueId, int cycle);
}
