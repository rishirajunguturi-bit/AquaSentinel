package com.aquasentinel.service;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Upstream geocoding adapter contract for OpenStreetMap search and reverse geocoding.
 */
public interface GeoClient {
    JsonNode searchPhoton(String query);

    JsonNode reverseNominatim(double lat, double lng);
}
