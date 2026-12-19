package com.aquasentinel.repository;

import com.aquasentinel.entity.RepairVerificationSubmission;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface RepairVerificationSubmissionRepository extends JpaRepository<RepairVerificationSubmission, Long> {
    List<RepairVerificationSubmission> findByIssueIdOrderBySubmissionNumberAsc(Long issueId);
    List<RepairVerificationSubmission> findByWorkOrderIdOrderBySubmissionNumberAsc(Long workOrderId);
    Optional<RepairVerificationSubmission> findFirstByIssueIdOrderBySubmissionNumberDesc(Long issueId);
    Optional<RepairVerificationSubmission> findFirstByWorkOrderIdOrderBySubmissionNumberDesc(Long workOrderId);
    List<RepairVerificationSubmission> findByVerificationStatusOrderBySubmittedAtDesc(String verificationStatus);
    long countByWorkOrderId(Long workOrderId);
}
