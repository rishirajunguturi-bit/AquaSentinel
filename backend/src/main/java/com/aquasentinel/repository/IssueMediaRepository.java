package com.aquasentinel.repository;

import com.aquasentinel.entity.IssueMedia;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface IssueMediaRepository extends JpaRepository<IssueMedia, Long> {
    List<IssueMedia> findByIssueIdOrderByUploadedAtAsc(Long issueId);
}
