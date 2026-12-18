package com.aquasentinel.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateSubCoordinatorRequest(
        @NotBlank @Size(max = 255) String name,
        @NotBlank @Email @Size(max = 255) String email,
        @NotBlank @Size(min = 6, max = 100) String password,
        @Size(max = 120) String assignedState,
        @Size(max = 120) String assignedDistrict,
        @Size(max = 30) String phone
) {}
