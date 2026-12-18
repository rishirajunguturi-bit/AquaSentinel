package com.aquasentinel.service;

import com.aquasentinel.dto.GeoSuggestion;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GeoServiceTest {

    @Mock
    private GeoClient geoClient;

    private ObjectMapper objectMapper;
    private AtomicLong currentMillis;
    private GeoService geoService;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        currentMillis = new AtomicLong(1_700_000_000_000L);
        Clock mutableClock = new Clock() {
            @Override
            public java.time.ZoneId getZone() { return ZoneOffset.UTC; }

            @Override
            public Clock withZone(java.time.ZoneId zone) { return this; }

            @Override
            public Instant instant() { return Instant.ofEpochMilli(currentMillis.get()); }
        };
        geoService = new GeoService(geoClient, mutableClock);
    }

    @Test
    void searchFiltersNonIndiaAndCapsAtFiveAndCaches() throws Exception {
        String photonJson = """
                {
                  "features": [
                    { "geometry": { "coordinates": [80.6932, 16.4896] }, "properties": { "name": "Kanuru Main Rd", "locality": "Kanuru", "city": "Vijayawada", "state": "Andhra Pradesh", "countrycode": "IN" } },
                    { "geometry": { "coordinates": [-0.12, 51.50] }, "properties": { "name": "Kanuru Cafe", "city": "London", "countrycode": "GB" } },
                    { "geometry": { "coordinates": [80.6950, 16.4910] }, "properties": { "name": "Chalasani Nagar", "city": "Vijayawada", "state": "Andhra Pradesh", "countrycode": "IN" } },
                    { "geometry": { "coordinates": [80.7000, 16.4920] }, "properties": { "name": "Autonagar", "city": "Vijayawada", "state": "Andhra Pradesh", "countrycode": "IN" } },
                    { "geometry": { "coordinates": [80.7050, 16.4930] }, "properties": { "name": "Poranki", "city": "Vijayawada", "state": "Andhra Pradesh", "countrycode": "IN" } },
                    { "geometry": { "coordinates": [80.7100, 16.4940] }, "properties": { "name": "Tadigadapa", "city": "Vijayawada", "state": "Andhra Pradesh", "countrycode": "IN" } },
                    { "geometry": { "coordinates": [80.7150, 16.4950] }, "properties": { "name": "Enikepadu", "city": "Vijayawada", "state": "Andhra Pradesh", "countrycode": "IN" } }
                  ]
                }
                """;
        JsonNode tree = objectMapper.readTree(photonJson);
        when(geoClient.searchPhoton("Kanuru")).thenReturn(tree);

        List<GeoSuggestion> first = geoService.search("Kanuru", "reporter@test.local");
        List<GeoSuggestion> cached = geoService.search("  kanuru ", "reporter@test.local");

        assertEquals(5, first.size());
        assertFalse(first.stream().anyMatch(s -> s.address().contains("London")));
        assertEquals("Kanuru Main Rd", first.get(0).landmark());
        assertEquals(first, cached);
        verify(geoClient, times(1)).searchPhoton("Kanuru");
    }

    @Test
    void searchMapsUpstreamErrorToBadGateway() {
        when(geoClient.searchPhoton("Kanuru")).thenThrow(new RestClientException("timeout"));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> geoService.search("Kanuru", "reporter@test.local"));
        assertEquals(HttpStatus.BAD_GATEWAY, ex.getStatusCode());
    }

    @Test
    void reverseEnforcesOneRequestPerSecondAndCachesByRoundedCoordinates() throws Exception {
        String nominatimJson = """
                {
                  "lat": "16.48967",
                  "lon": "80.69327",
                  "display_name": "PVP Siddhartha Rd, Kanuru, Vijayawada, Andhra Pradesh, India",
                  "address": { "suburb": "Kanuru", "city": "Vijayawada", "country_code": "in" }
                }
                """;
        when(geoClient.reverseNominatim(anyDouble(), anyDouble())).thenReturn(objectMapper.readTree(nominatimJson));

        GeoSuggestion first = geoService.reverse(16.489671, 80.693266, "reporter@test.local");
        assertEquals("Kanuru", first.landmark());
        assertTrue(first.address().contains("Kanuru"));

        // Same coordinate (within ~1 m) served from cache even immediately
        GeoSuggestion cached = geoService.reverse(16.489674, 80.693269, "reporter@test.local");
        assertEquals(first, cached);
        verify(geoClient, times(1)).reverseNominatim(anyDouble(), anyDouble());

        // Different coordinate within < 1 second rejected cleanly with 429
        currentMillis.addAndGet(400);
        ResponseStatusException throttled = assertThrows(ResponseStatusException.class,
                () -> geoService.reverse(12.9716, 77.5946, "reporter@test.local"));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, throttled.getStatusCode());

        // Once >= 1 second elapsed, new coordinate succeeds
        currentMillis.addAndGet(700);
        GeoSuggestion second = geoService.reverse(12.9716, 77.5946, "reporter@test.local");
        assertNotNull(second);
        verify(geoClient, times(2)).reverseNominatim(anyDouble(), anyDouble());
    }

    @Test
    void reverseRejectsInvalidCoordinatesAndUserRateLimitTriggersAtThirty() throws Exception {
        ResponseStatusException badLat = assertThrows(ResponseStatusException.class,
                () -> geoService.reverse(95.0, 77.5, "reporter@test.local"));
        assertEquals(HttpStatus.BAD_REQUEST, badLat.getStatusCode());

        when(geoClient.searchPhoton("Kanuru")).thenReturn(objectMapper.readTree("{\"features\":[]}"));
        for (int i = 0; i < GeoService.USER_LIMIT_PER_MINUTE - 1; i++) {
            geoService.search("Kanuru", "reporter@test.local");
        }

        ResponseStatusException limited = assertThrows(ResponseStatusException.class,
                () -> geoService.search("Kanuru", "reporter@test.local"));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, limited.getStatusCode());
    }
}
