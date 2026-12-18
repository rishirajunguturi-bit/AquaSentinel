package com.aquasentinel.repository;

import com.aquasentinel.entity.IssueCategory;
import com.aquasentinel.entity.IssueStatus;
import com.aquasentinel.entity.WaterIssue;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;

public interface WaterIssueRepository extends JpaRepository<WaterIssue, Long>, JpaSpecificationExecutor<WaterIssue> {
    Page<WaterIssue> findByReporterId(Long reporterId, Pageable pageable);
    Page<WaterIssue> findByReporterIdAndStatus(Long reporterId, IssueStatus status, Pageable pageable);

    @Query("""
            SELECT w FROM WaterIssue w
            WHERE w.category = :category
              AND w.id <> :excludeId
              AND w.status NOT IN :excludedStatuses
              AND w.latitude BETWEEN :minLat AND :maxLat
              AND w.longitude BETWEEN :minLng AND :maxLng
            """)
    List<WaterIssue> findDuplicateBoundingBoxCandidates(
            @Param("category") IssueCategory category,
            @Param("excludeId") Long excludeId,
            @Param("excludedStatuses") List<IssueStatus> excludedStatuses,
            @Param("minLat") BigDecimal minLat,
            @Param("maxLat") BigDecimal maxLat,
            @Param("minLng") BigDecimal minLng,
            @Param("maxLng") BigDecimal maxLng
    );
}
