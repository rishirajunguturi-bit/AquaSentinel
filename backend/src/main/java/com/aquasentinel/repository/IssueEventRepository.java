package com.aquasentinel.repository;

import com.aquasentinel.entity.IssueEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface IssueEventRepository extends JpaRepository<IssueEvent, Long> {
    List<IssueEvent> findByIssueIdOrderByCreatedAtAsc(Long issueId);
}
