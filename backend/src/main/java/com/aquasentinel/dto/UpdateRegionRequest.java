package com.aquasentinel.dto;

import jakarta.validation.constraints.Size;

public record UpdateRegionRequest(
        @Size(max = 120) String assignedState,
        @Size(max = 120) String assignedDistrict
) {}
