package com.aquasentinel.repository;

import com.aquasentinel.entity.IssueStatus;
import com.aquasentinel.entity.WorkOrder;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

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
    long countByTechnicianIdAndStatus(Long technicianId, IssueStatus status);

    @EntityGraph(attributePaths = "issue")
    List<WorkOrder> findByTechnicianIdAndStatusInOrderByDueAtAsc(Long technicianId, List<IssueStatus> statuses);

    @EntityGraph(attributePaths = "issue")
    List<WorkOrder> findByTechnicianIdInAndStatusInOrderByDueAtAsc(List<Long> technicianIds, List<IssueStatus> statuses);

    @Query("SELECT wo.technicianId, COUNT(wo) FROM WorkOrder wo WHERE wo.technicianId IN :technicianIds AND wo.status = :status GROUP BY wo.technicianId")
    List<Object[]> countGroupedByTechnicianIdInAndStatus(
            @Param("technicianIds") List<Long> technicianIds,
            @Param("status") IssueStatus status
    );
}
