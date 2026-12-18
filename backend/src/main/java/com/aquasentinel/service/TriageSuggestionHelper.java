package com.aquasentinel.service;

import com.aquasentinel.dto.IssueResponse;
import com.aquasentinel.entity.IssueCategory;
import com.aquasentinel.entity.IssueStatus;
import com.aquasentinel.entity.Priority;
import com.aquasentinel.entity.WaterIssue;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Shared rule-based triage priority scorer (combined with ONNX binary verification status)
 * when the dataset only provides binary leakage detection.
 */
final class TriageSuggestionHelper {

    private static final String DEFAULT_SEVERITY_NOTE =
            "Trained dataset model (aquasentinel-mobilenetv3-binary-v2) performs binary POSITIVE/NEGATIVE leakage verification only; using rule-based triage priority with coordinator override.";

    private TriageSuggestionHelper() {
    }

    static IssueResponse.SuggestedPriorityItem suggestPriority(WaterIssue issue, LeakMlAnalyzer analyzer) {
        int score = 0;
        List<String> factors = new ArrayList<>();

        Priority sev = issue.getSeverity();
        if (sev == Priority.CRITICAL) {
            score += 55;
            factors.add("Reported severity: Critical (+55)");
        } else if (sev == Priority.HIGH) {
            score += 42;
            factors.add("Reported severity: High (+42)");
        } else if (sev == Priority.MEDIUM) {
            score += 26;
            factors.add("Reported severity: Medium (+26)");
        } else if (sev == Priority.LOW) {
            score += 12;
            factors.add("Reported severity: Low (+12)");
        }

        IssueCategory cat = issue.getCategory();
        if (cat == IssueCategory.PIPE_BURST) {
            score += 25;
            factors.add("Category: Pipe burst (+25)");
        } else if (cat == IssueCategory.TANK_OVERFLOW) {
            score += 20;
            factors.add("Category: Tank overflow (+20)");
        } else if (cat == IssueCategory.PUBLIC_TAP_LEAK) {
            score += 14;
            factors.add("Category: Public tap leak (+14)");
        } else if (cat == IssueCategory.WATER_WASTAGE) {
            score += 10;
            factors.add("Category: Water wastage (+10)");
        } else if (cat != null) {
            score += 6;
            factors.add("Category: Other (+6)");
        }

        long ageHours = 0;
        if (issue.getCreatedAt() != null && issue.getStatus() != IssueStatus.RESOLVED) {
            ageHours = Math.max(0, Duration.between(issue.getCreatedAt(), Instant.now()).toHours());
            int agePoints = (int) Math.min(18, ageHours / 4);
            if (agePoints > 0) {
                score += agePoints;
                factors.add("Issue age: " + ageHours + "h (+" + agePoints + ")");
            }
        }

        if (issue.getReopenCount() > 0) {
            score += 15;
            factors.add("Reopened " + issue.getReopenCount() + "x (+15)");
        }

        if ("POSITIVE".equals(issue.getMlVerificationStatus())) {
            score += 10;
            long pct = issue.getMlLeakProbability() != null ? Math.round(issue.getMlLeakProbability() * 100) : 0;
            factors.add("ML verified leak " + pct + "% (+10)");
        } else if (issue.getMlVerificationStatus() != null) {
            factors.add("ML status: " + issue.getMlVerificationStatus() + " (manual review)");
        }

        Priority suggested;
        if (score >= 80) {
            suggested = Priority.CRITICAL;
        } else if (score >= 58) {
            suggested = Priority.HIGH;
        } else if (score >= 34) {
            suggested = Priority.MEDIUM;
        } else {
            suggested = Priority.LOW;
        }

        String summary = String.format("Suggested: %s (score %d, age %dh)", suggested.name(), score, ageHours);
        return new IssueResponse.SuggestedPriorityItem(suggested.name(), score, summary, List.copyOf(factors));
    }

    static boolean supportsSeverity(LeakMlAnalyzer analyzer) {
        return analyzer != null && analyzer.supportsSeverityClassification();
    }

    static String modelVersion(WaterIssue issue, LeakMlAnalyzer analyzer) {
        if (issue.getMlModelVersion() != null) return issue.getMlModelVersion();
        return analyzer != null ? analyzer.getModelVersion() : null;
    }

    static String severityNote(LeakMlAnalyzer analyzer) {
        return analyzer != null ? analyzer.getSeverityModelNote() : DEFAULT_SEVERITY_NOTE;
    }
}
