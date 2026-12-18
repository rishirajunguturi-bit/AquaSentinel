package com.aquasentinel.service;

import com.aquasentinel.entity.Role;
import com.aquasentinel.entity.User;
import com.aquasentinel.entity.WaterIssue;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.Arrays;
import java.util.List;

/**
 * Shared authorization helper enforcing global Super Admin vs region-scoped Sub-Coordinator access.
 */
public final class RegionScopeHelper {

    private RegionScopeHelper() {}

    public static boolean isPrimaryCoordinator(User user) {
        return user != null && user.getRole() == Role.COORDINATOR && user.isPrimaryCoordinator();
    }

    public static boolean hasAssignedRegion(User user) {
        return user != null && (hasText(user.getAssignedDistrict()) || hasText(user.getAssignedState()));
    }

    public static List<String> regionTokens(User coordinator) {
        if (coordinator == null) return List.of();
        if (hasText(coordinator.getAssignedDistrict())) {
            return Arrays.stream(coordinator.getAssignedDistrict().split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .map(String::toLowerCase)
                    .toList();
        }
        if (hasText(coordinator.getAssignedState())) {
            return Arrays.stream(coordinator.getAssignedState().split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .map(String::toLowerCase)
                    .toList();
        }
        return List.of();
    }

    public static boolean matchesIssueRegion(User coordinator, WaterIssue issue) {
        if (isPrimaryCoordinator(coordinator)) {
            return true;
        }
        if (coordinator == null || coordinator.getRole() != Role.COORDINATOR || issue == null) {
            return false;
        }
        List<String> tokens = regionTokens(coordinator);
        if (tokens.isEmpty()) {
            return false;
        }
        String combined = ((issue.getAddress() != null ? issue.getAddress() : "") + " "
                + (issue.getLandmark() != null ? issue.getLandmark() : "")).toLowerCase();
        return tokens.stream().anyMatch(combined::contains);
    }

    public static boolean matchesAddressText(User coordinator, String addressText) {
        if (isPrimaryCoordinator(coordinator)) {
            return true;
        }
        List<String> tokens = regionTokens(coordinator);
        if (tokens.isEmpty() || addressText == null || addressText.isBlank()) {
            return false;
        }
        String lower = addressText.toLowerCase();
        return tokens.stream().anyMatch(lower::contains);
    }

    public static void assertCanManageIssue(User coordinator, WaterIssue issue) {
        if (!matchesIssueRegion(coordinator, issue)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Access denied: this issue is outside your assigned region");
        }
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
