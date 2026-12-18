package com.aquasentinel.service;

import com.aquasentinel.dto.GeoSuggestion;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Backend geocoding adapter backed by Photon (India search) and Nominatim (reverse geocoding).
 * Caches responses and enforces both per-user rate limits and Nominatim's 1 req/s policy.
 */
@Service
public class GeoService {

    static final int MAX_SEARCH_RESULTS = 5;
    static final int MAX_CACHE_ENTRIES = 500;
    static final int USER_LIMIT_PER_MINUTE = 30;
    static final long USER_WINDOW_MS = 60_000L;
    static final long NOMINATIM_MIN_INTERVAL_MS = 1_000L;

    private final GeoClient geoClient;
    private final Clock clock;

    private final Map<String, List<GeoSuggestion>> searchCache = createBoundedCache();
    private final Map<String, GeoSuggestion> reverseCache = createBoundedCache();
    private final Map<String, Deque<Long>> userRequestTimestamps = new LinkedHashMap<>();
    private final Object nominatimLock = new Object();
    private long lastNominatimCallMs = -NOMINATIM_MIN_INTERVAL_MS;

    public GeoService(GeoClient geoClient, Clock clock) {
        this.geoClient = geoClient;
        this.clock = clock;
    }

    public List<GeoSuggestion> search(String rawQuery, String userKey) {
        enforceUserRateLimit(userKey);

        if (rawQuery == null || rawQuery.trim().length() < 2) {
            return List.of();
        }
        String query = rawQuery.trim();
        String cacheKey = query.toLowerCase(Locale.ROOT);

        List<GeoSuggestion> cached = searchCache.get(cacheKey);
        if (cached != null) {
            return cached;
        }

        JsonNode root;
        try {
            root = geoClient.searchPhoton(query);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Address search service unavailable");
        }

        List<GeoSuggestion> results = parsePhotonResults(root);
        searchCache.put(cacheKey, results);
        return results;
    }

    public GeoSuggestion reverse(double lat, double lng, String userKey) {
        enforceUserRateLimit(userKey);
        validateCoordinates(lat, lng);

        String cacheKey = String.format(Locale.ROOT, "%.5f,%.5f", lat, lng);
        GeoSuggestion cached = reverseCache.get(cacheKey);
        if (cached != null) {
            return cached;
        }

        JsonNode root;
        synchronized (nominatimLock) {
            GeoSuggestion doubleChecked = reverseCache.get(cacheKey);
            if (doubleChecked != null) {
                return doubleChecked;
            }

            long now = clock.millis();
            if (now - lastNominatimCallMs < NOMINATIM_MIN_INTERVAL_MS) {
                throw new ResponseStatusException(
                        HttpStatus.TOO_MANY_REQUESTS,
                        "Reverse geocoding rate limit exceeded (max 1 request/second)"
                );
            }
            lastNominatimCallMs = now;

            try {
                root = geoClient.reverseNominatim(lat, lng);
            } catch (Exception ex) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Reverse geocoding service unavailable");
            }
        }

        GeoSuggestion result = parseNominatimResult(root, lat, lng);
        reverseCache.put(cacheKey, result);
        return result;
    }

    private synchronized void enforceUserRateLimit(String userKey) {
        String key = (userKey != null && !userKey.isBlank()) ? userKey : "anonymous";
        long now = clock.millis();
        Deque<Long> window = userRequestTimestamps.computeIfAbsent(key, k -> new ArrayDeque<>());
        while (!window.isEmpty() && now - window.peekFirst() >= USER_WINDOW_MS) {
            window.removeFirst();
        }
        if (window.size() >= USER_LIMIT_PER_MINUTE) {
            throw new ResponseStatusException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Too many location requests. Please wait a moment and try again."
            );
        }
        window.addLast(now);
    }

    private void validateCoordinates(double lat, double lng) {
        if (!Double.isFinite(lat) || lat < -90.0 || lat > 90.0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Latitude must be between -90 and 90");
        }
        if (!Double.isFinite(lng) || lng < -180.0 || lng > 180.0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Longitude must be between -180 and 180");
        }
    }

    private List<GeoSuggestion> parsePhotonResults(JsonNode root) {
        if (root == null || !root.has("features") || !root.get("features").isArray()) {
            return List.of();
        }

        List<GeoSuggestion> suggestions = new ArrayList<>();
        for (JsonNode feature : root.get("features")) {
            JsonNode coords = feature.path("geometry").path("coordinates");
            if (!coords.isArray() || coords.size() < 2) {
                continue;
            }
            double lng = coords.get(0).asDouble();
            double lat = coords.get(1).asDouble();
            JsonNode props = feature.path("properties");

            String countryCode = textOrNull(props, "countrycode");
            if (countryCode != null && !"IN".equalsIgnoreCase(countryCode)) {
                continue;
            }
            if (!isWithinIndiaBounds(lat, lng)) {
                continue;
            }

            String name = textOrNull(props, "name");
            String street = textOrNull(props, "street");
            String houseNumber = textOrNull(props, "housenumber");
            String locality = firstNonBlank(
                    textOrNull(props, "locality"),
                    textOrNull(props, "district"),
                    textOrNull(props, "suburb")
            );
            String city = firstNonBlank(textOrNull(props, "city"), textOrNull(props, "county"));
            String state = textOrNull(props, "state");
            String postcode = textOrNull(props, "postcode");
            String country = firstNonBlank(textOrNull(props, "country"), "India");

            String streetPart = joinNonBlank(" ", houseNumber, street);
            String fullAddress = joinDistinctNonBlank(", ", name, streetPart, locality, city, state, postcode, country);
            if (fullAddress.isBlank()) {
                continue;
            }

            String landmark = pickLandmark(name, locality, street, city);
            suggestions.add(new GeoSuggestion(fullAddress, fullAddress, landmark, lat, lng));
            if (suggestions.size() >= MAX_SEARCH_RESULTS) {
                break;
            }
        }
        return List.copyOf(suggestions);
    }

    private GeoSuggestion parseNominatimResult(JsonNode root, double fallbackLat, double fallbackLng) {
        if (root == null || root.has("error")) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Unable to resolve address for location");
        }
        String displayName = textOrNull(root, "display_name");
        if (displayName == null) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "No address returned for coordinates");
        }

        double lat = root.has("lat") ? root.get("lat").asDouble(fallbackLat) : fallbackLat;
        double lng = root.has("lon") ? root.get("lon").asDouble(fallbackLng) : fallbackLng;
        JsonNode addr = root.path("address");
        String landmark = firstNonBlank(
                textOrNull(root, "name"),
                textOrNull(addr, "amenity"),
                textOrNull(addr, "neighbourhood"),
                textOrNull(addr, "suburb"),
                textOrNull(addr, "village")
        );

        return new GeoSuggestion(displayName, displayName, landmark, lat, lng);
    }

    private boolean isWithinIndiaBounds(double lat, double lng) {
        return lat >= 6.5 && lat <= 37.8 && lng >= 68.0 && lng <= 97.6;
    }

    private String pickLandmark(String name, String locality, String street, String city) {
        if (name != null && !name.equalsIgnoreCase(city) && !name.equalsIgnoreCase(street)) {
            return name;
        }
        return locality;
    }

    private String textOrNull(JsonNode node, String field) {
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return null;
        }
        String val = node.get(field).asText("").trim();
        return val.isEmpty() ? null : val;
    }

    private String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) {
                return v;
            }
        }
        return null;
    }

    private String joinNonBlank(String delimiter, String... values) {
        List<String> parts = new ArrayList<>();
        for (String v : values) {
            if (v != null && !v.isBlank()) {
                parts.add(v);
            }
        }
        return String.join(delimiter, parts);
    }

    private String joinDistinctNonBlank(String delimiter, String... values) {
        Set<String> seen = new LinkedHashSet<>();
        for (String v : values) {
            if (v != null && !v.isBlank()) {
                seen.add(v);
            }
        }
        return String.join(delimiter, seen);
    }

    private static <V> Map<String, V> createBoundedCache() {
        return Collections.synchronizedMap(new LinkedHashMap<>(64, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, V> eldest) {
                return size() > MAX_CACHE_ENTRIES;
            }
        });
    }
}
