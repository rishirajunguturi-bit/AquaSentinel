package com.aquasentinel.repository;

import com.aquasentinel.entity.IssueEvent;
import org.springframework.data.jpa.repository.JpaRepository;

public interface IssueEventRepository extends JpaRepository<IssueEvent, Long> {
}
