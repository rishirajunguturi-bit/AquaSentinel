package com.aquasentinel.repository;

import com.aquasentinel.entity.IssueStatus;
import com.aquasentinel.entity.WaterIssue;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface WaterIssueRepository extends JpaRepository<WaterIssue, Long>, JpaSpecificationExecutor<WaterIssue> {
    Page<WaterIssue> findByReporterId(Long reporterId, Pageable pageable);
    Page<WaterIssue> findByReporterIdAndStatus(Long reporterId, IssueStatus status, Pageable pageable);
}
