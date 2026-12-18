package com.aquasentinel.dto;

public class AuthResponse {
    private final String token;
    private final Long id;
    private final String name;
    private final String email;
    private final String role;
    private final boolean primaryCoordinator;
    private final String assignedState;
    private final String assignedDistrict;
    private final String accountStatus;
    private final int violationCount;
    private final boolean profileComplete;

    public AuthResponse(String token, Long id, String name, String email, String role) {
        this(token, id, name, email, role, false, null, null, "ACTIVE", 0, false);
    }

    public AuthResponse(
            String token,
            Long id,
            String name,
            String email,
            String role,
            boolean primaryCoordinator,
            String assignedState,
            String assignedDistrict,
            String accountStatus,
            int violationCount) {
        this(token, id, name, email, role, primaryCoordinator, assignedState, assignedDistrict,
                accountStatus, violationCount, false);
    }

    public AuthResponse(
            String token,
            Long id,
            String name,
            String email,
            String role,
            boolean primaryCoordinator,
            String assignedState,
            String assignedDistrict,
            String accountStatus,
            int violationCount,
            boolean profileComplete) {
        this.token = token;
        this.id = id;
        this.name = name;
        this.email = email;
        this.role = role;
        this.primaryCoordinator = primaryCoordinator;
        this.assignedState = assignedState;
        this.assignedDistrict = assignedDistrict;
        this.accountStatus = accountStatus;
        this.violationCount = violationCount;
        this.profileComplete = profileComplete;
    }

    public String getToken() { return token; }
    public Long getId() { return id; }
    public String getName() { return name; }
    public String getEmail() { return email; }
    public String getRole() { return role; }
    public boolean isPrimaryCoordinator() { return primaryCoordinator; }
    public String getAssignedState() { return assignedState; }
    public String getAssignedDistrict() { return assignedDistrict; }
    public String getAccountStatus() { return accountStatus; }
    public int getViolationCount() { return violationCount; }
    public boolean isProfileComplete() { return profileComplete; }
}
