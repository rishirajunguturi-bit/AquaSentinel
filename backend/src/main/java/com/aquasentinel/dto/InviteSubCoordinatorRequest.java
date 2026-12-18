package com.aquasentinel.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record InviteSubCoordinatorRequest(
        @NotBlank @Email @Size(max = 255) String email,
        @Size(max = 255) String name,
        @Size(max = 120) String assignedState,
        @Size(max = 120) String assignedDistrict,
        Integer expiresHours
) {}
