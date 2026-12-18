package com.aquasentinel.dto;

/**
 * Normalized location suggestion or reverse-geocoded address returned by backend geo adapters.
 */
public record GeoSuggestion(
        String label,
        String address,
        String landmark,
        double latitude,
        double longitude
) {
}
