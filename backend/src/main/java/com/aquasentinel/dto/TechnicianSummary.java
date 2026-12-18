package com.aquasentinel.dto;

import java.math.BigDecimal;

public record TechnicianSummary(
        Long id,
        String name,
        String baseAddress,
        BigDecimal baseLat,
        BigDecimal baseLng,
        boolean blocked
) {}
