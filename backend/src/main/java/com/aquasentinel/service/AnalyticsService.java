package com.aquasentinel.service;

import com.aquasentinel.entity.IssueEvent;
import com.aquasentinel.entity.IssueStatus;
import com.aquasentinel.entity.WaterIssue;
import com.aquasentinel.repository.IssueEventRepository;
import com.aquasentinel.repository.WaterIssueRepository;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class AnalyticsService {

    private final WaterIssueRepository issueRepository;
    private final IssueEventRepository eventRepository;

    public AnalyticsService(WaterIssueRepository issueRepository, IssueEventRepository eventRepository) {
        this.issueRepository = issueRepository;
        this.eventRepository = eventRepository;
    }

    public Map<String, Object> getServicePerformance(Instant from, Instant to) {
        List<WaterIssue> issues = issueRepository.findAll().stream()
                .filter(i -> from == null || !i.getCreatedAt().isBefore(from))
                .filter(i -> to == null || !i.getCreatedAt().isAfter(to))
                .toList();

        List<WaterIssue> nonDuplicate = issues.stream()
                .filter(i -> i.getStatus() != IssueStatus.DUPLICATE)
                .toList();

        long resolvedCount = nonDuplicate.stream()
                .filter(i -> i.getStatus() == IssueStatus.RESOLVED)
                .count();

        double closureRate = nonDuplicate.isEmpty()
                ? 0.0
                : Math.round(((double) resolvedCount / nonDuplicate.size()) * 1000.0) / 10.0;

        Map<String, Long> countsByStatus = issues.stream()
                .collect(Collectors.groupingBy(i -> i.getStatus().name(), Collectors.counting()));

        Map<String, Long> countsByCategory = issues.stream()
                .collect(Collectors.groupingBy(i -> i.getCategory().name(), Collectors.counting()));

        // Repeat locations: 2+ non-duplicate issues with same coordinates rounded to 3 decimals
        long repeatLocations = nonDuplicate.stream()
                .collect(Collectors.groupingBy(
                        i -> round3(i.getLatitude()) + "," + round3(i.getLongitude()),
                        Collectors.counting()))
                .values().stream()
                .filter(c -> c >= 2)
                .count();

        // Median response time (hours from createdAt to first ACCEPTED)
        List<Double> responseHours = new ArrayList<>();
        for (WaterIssue issue : nonDuplicate) {
            List<IssueEvent> events = eventRepository.findByIssueIdOrderByCreatedAtAsc(issue.getId());
            events.stream()
                    .filter(e -> e.getNewStatus() == IssueStatus.ACCEPTED)
                    .findFirst()
                    .ifPresent(accepted -> {
                        double hours = Duration.between(issue.getCreatedAt(), accepted.getCreatedAt()).toMinutes() / 60.0;
                        responseHours.add(Math.max(0.0, hours));
                    });
        }
        Collections.sort(responseHours);
        double medianResponseHours = 0.0;
        if (!responseHours.isEmpty()) {
            int mid = responseHours.size() / 2;
            medianResponseHours = responseHours.size() % 2 == 1
                    ? responseHours.get(mid)
                    : (responseHours.get(mid - 1) + responseHours.get(mid)) / 2.0;
            medianResponseHours = Math.round(medianResponseHours * 10.0) / 10.0;
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("totalIssues", issues.size());
        result.put("nonDuplicateIssues", nonDuplicate.size());
        result.put("resolvedIssues", resolvedCount);
        result.put("closureRatePercent", closureRate);
        result.put("medianResponseHours", medianResponseHours);
        result.put("repeatLocations", repeatLocations);
        result.put("countsByStatus", countsByStatus);
        result.put("countsByCategory", countsByCategory);
        return result;
    }

    public String exportIssuesCsv() {
        List<WaterIssue> issues = issueRepository.findAll();
        StringBuilder sb = new StringBuilder("id,category,status,priority,severity,address,latitude,longitude,createdAt\n");
        for (WaterIssue i : issues) {
            sb.append(i.getId()).append(',')
              .append(i.getCategory()).append(',')
              .append(i.getStatus()).append(',')
              .append(i.getPriority() != null ? i.getPriority() : "").append(',')
              .append(i.getSeverity() != null ? i.getSeverity() : "").append(',')
              .append('"').append(i.getAddress() != null ? i.getAddress().replace("\"", "\"\"") : "").append('"').append(',')
              .append(i.getLatitude()).append(',')
              .append(i.getLongitude()).append(',')
              .append(i.getCreatedAt()).append('\n');
        }
        return sb.toString();
    }

    private String round3(BigDecimal val) {
        return val.setScale(3, RoundingMode.HALF_UP).toPlainString();
    }
}
