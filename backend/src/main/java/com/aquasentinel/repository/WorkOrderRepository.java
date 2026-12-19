package com.aquasentinel.repository;

import com.aquasentinel.entity.IssueStatus;
import com.aquasentinel.entity.WorkOrder;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface WorkOrderRepository extends JpaRepository<WorkOrder, Long> {
    boolean existsByIssueIdAndStatusIn(Long issueId, List<IssueStatus> statuses);
    boolean existsByIssueIdAndTechnicianId(Long issueId, Long technicianId);
    Optional<WorkOrder> findFirstByIssueIdOrderByCreatedAtDesc(Long issueId);
    Page<WorkOrder> findByTechnicianId(Long technicianId, Pageable pageable);
    Page<WorkOrder> findByTechnicianIdAndStatus(Long technicianId, IssueStatus status, Pageable pageable);
    List<WorkOrder> findByStatusNot(IssueStatus status);
    long countByTechnicianIdAndStatusIn(Long technicianId, List<IssueStatus> statuses);
}
