package com.aquasentinel.controller;

import com.aquasentinel.dto.GeoSuggestion;
import com.aquasentinel.service.GeoService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/geo")
public class GeoController {

    private final GeoService geoService;

    public GeoController(GeoService geoService) {
        this.geoService = geoService;
    }

    @GetMapping("/search")
    public List<GeoSuggestion> search(@RequestParam String q, Authentication authentication) {
        return geoService.search(q, authentication.getName());
    }

    @GetMapping("/reverse")
    public GeoSuggestion reverse(
            @RequestParam double lat,
            @RequestParam double lng,
            Authentication authentication
    ) {
        return geoService.reverse(lat, lng, authentication.getName());
    }
}
