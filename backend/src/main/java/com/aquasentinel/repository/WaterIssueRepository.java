package com.aquasentinel.repository;

import com.aquasentinel.entity.WaterIssue;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WaterIssueRepository extends JpaRepository<WaterIssue, Long> {
}
