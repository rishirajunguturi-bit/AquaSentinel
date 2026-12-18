package com.aquasentinel.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * HTTP client for OpenStreetMap-based Photon search and Nominatim reverse geocoding.
 */
@Component
public class HttpGeoClient implements GeoClient {

    private static final String USER_AGENT = "AquaSentinel/1.0 (+https://github.com/sarthak-panda-18/AquaSentinel)";
    private static final String INDIA_BBOX = "68.1,6.7,97.4,37.6";

    private final RestClient photonClient;
    private final RestClient nominatimClient;

    public HttpGeoClient() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(4000);
        factory.setReadTimeout(5000);

        this.photonClient = RestClient.builder()
                .baseUrl("https://photon.komoot.io")
                .requestFactory(factory)
                .defaultHeader(HttpHeaders.USER_AGENT, USER_AGENT)
                .build();

        this.nominatimClient = RestClient.builder()
                .baseUrl("https://nominatim.openstreetmap.org")
                .requestFactory(factory)
                .defaultHeader(HttpHeaders.USER_AGENT, USER_AGENT)
                .build();
    }

    @Override
    public JsonNode searchPhoton(String query) {
        return photonClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/api")
                        .queryParam("q", query)
                        .queryParam("limit", 10)
                        .queryParam("bbox", INDIA_BBOX)
                        .queryParam("lang", "en")
                        .build())
                .retrieve()
                .body(JsonNode.class);
    }

    @Override
    public JsonNode reverseNominatim(double lat, double lng) {
        return nominatimClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/reverse")
                        .queryParam("format", "jsonv2")
                        .queryParam("lat", lat)
                        .queryParam("lon", lng)
                        .queryParam("addressdetails", 1)
                        .build())
                .retrieve()
                .body(JsonNode.class);
    }
}
