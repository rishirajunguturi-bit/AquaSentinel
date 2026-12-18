package com.aquasentinel.controller;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/role-check")
public class RoleCheckController {

    @GetMapping("/reporter")
    @PreAuthorize("hasRole('REPORTER')")
    public Map<String, String> reporterOnly() {
        return Map.of("role", "REPORTER", "access", "granted");
    }

    @GetMapping("/coordinator")
    @PreAuthorize("hasRole('COORDINATOR')")
    public Map<String, String> coordinatorOnly() {
        return Map.of("role", "COORDINATOR", "access", "granted");
    }

    @GetMapping("/primary-coordinator")
    @PreAuthorize("hasRole('PRIMARY_COORDINATOR')")
    public Map<String, String> primaryCoordinatorOnly() {
        return Map.of("role", "PRIMARY_COORDINATOR", "access", "granted");
    }

    @GetMapping("/technician")
    @PreAuthorize("hasRole('TECHNICIAN')")
    public Map<String, String> technicianOnly() {
        return Map.of("role", "TECHNICIAN", "access", "granted");
    }
}
