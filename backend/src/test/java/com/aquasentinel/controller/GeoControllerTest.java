package com.aquasentinel.controller;

import com.aquasentinel.config.SecurityConfig;
import com.aquasentinel.entity.Role;
import com.aquasentinel.entity.User;
import com.aquasentinel.repository.UserRepository;
import com.aquasentinel.security.CustomUserDetailsService;
import com.aquasentinel.security.JwtAuthenticationFilter;
import com.aquasentinel.security.JwtService;
import com.aquasentinel.service.GeoClient;
import com.aquasentinel.service.GeoService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Optional;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(
        controllers = GeoController.class,
        properties = {
                "app.jwt.secret=test-jwt-secret-must-be-at-least-32-chars",
                "app.jwt.expiration-ms=86400000",
                "app.cors.allowed-origin=http://localhost:5173"
        }
)
@Import({
        SecurityConfig.class,
        JwtAuthenticationFilter.class,
        JwtService.class,
        CustomUserDetailsService.class,
        GeoService.class
})
class GeoControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private GeoClient geoClient;

    @MockitoBean
    private UserRepository userRepository;

    private String bearerToken;

    @BeforeEach
    void setUpAuth() {
        User reporter = new User();
        reporter.setName("Test Reporter");
        reporter.setEmail("reporter@test.local");
        reporter.setPasswordHash("hashed");
        reporter.setRole(Role.REPORTER);

        when(userRepository.findByEmail("reporter@test.local")).thenReturn(Optional.of(reporter));
        bearerToken = "Bearer " + jwtService.generateToken(reporter);
    }

    @Test
    void unauthenticatedRequestsReturnUnauthorized() throws Exception {
        mockMvc.perform(get("/api/geo/search").param("q", "Kanuru"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/geo/reverse").param("lat", "16.4896").param("lng", "80.6932"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void authenticatedSearchAndReverseReturnNormalizedResults() throws Exception {
        String photonJson = """
                {
                  "features": [
                    {
                      "geometry": { "coordinates": [80.6932, 16.4896] },
                      "properties": { "name": "Kanuru", "city": "Vijayawada", "state": "Andhra Pradesh", "countrycode": "IN" }
                    }
                  ]
                }
                """;
        String nominatimJson = """
                {
                  "lat": "16.4896",
                  "lon": "80.6932",
                  "display_name": "Kanuru, Vijayawada, Andhra Pradesh, India",
                  "address": { "suburb": "Kanuru", "city": "Vijayawada" }
                }
                """;
        when(geoClient.searchPhoton("Kanuru")).thenReturn(objectMapper.readTree(photonJson));
        when(geoClient.reverseNominatim(16.4896, 80.6932)).thenReturn(objectMapper.readTree(nominatimJson));

        mockMvc.perform(get("/api/geo/search")
                        .header("Authorization", bearerToken)
                        .param("q", "Kanuru"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].landmark").value("Kanuru"))
                .andExpect(jsonPath("$[0].latitude").value(16.4896));

        mockMvc.perform(get("/api/geo/reverse")
                        .header("Authorization", bearerToken)
                        .param("lat", "16.4896")
                        .param("lng", "80.6932"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.address").value("Kanuru, Vijayawada, Andhra Pradesh, India"));
    }

    @Test
    void invalidCoordinatesReturnBadRequest() throws Exception {
        mockMvc.perform(get("/api/geo/reverse")
                        .header("Authorization", bearerToken)
                        .param("lat", "95.0")
                        .param("lng", "80.6932"))
                .andExpect(status().isBadRequest());
    }
}
