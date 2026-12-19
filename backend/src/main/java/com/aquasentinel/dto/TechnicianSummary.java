package com.aquasentinel.dto;

import java.math.BigDecimal;

public record TechnicianSummary(
        Long id,
        String name,
        String baseAddress,
        BigDecimal baseLat,
        BigDecimal baseLng,
        boolean blocked,
        long activeWorkload,
        String accountStatus
) {
    public TechnicianSummary(Long id, String name, String baseAddress, BigDecimal baseLat, BigDecimal baseLng, boolean blocked) {
        this(id, name, baseAddress, baseLat, baseLng, blocked, 0L, "ACTIVE");
    }
}
