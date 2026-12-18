package com.aquasentinel.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AcceptInviteRequest(
        @NotBlank String token,
        @NotBlank @Size(max = 255) String name,
        @NotBlank @Size(min = 6, max = 100) String password,
        @Size(max = 30) String phone
) {}
