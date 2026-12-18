package com.aquasentinel.controller;

import com.aquasentinel.config.SecurityConfig;
import com.aquasentinel.dto.MlAnalysisResult;
import com.aquasentinel.entity.Role;
import com.aquasentinel.entity.User;
import com.aquasentinel.repository.UserRepository;
import com.aquasentinel.security.CustomUserDetailsService;
import com.aquasentinel.security.JwtAuthenticationFilter;
import com.aquasentinel.security.JwtService;
import com.aquasentinel.service.FileStorageService;
import com.aquasentinel.service.LeakMlAnalyzer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(
        controllers = MlController.class,
        properties = {
                "app.jwt.secret=test-jwt-secret-must-be-at-least-32-chars",
                "app.jwt.expiration-ms=86400000",
                "app.cors.allowed-origin=http://localhost:5173",
                "app.ml.positive-threshold=0.60",
                "app.ml.uncertain-low-threshold=0.40"
        }
)
@Import({
        SecurityConfig.class,
        JwtAuthenticationFilter.class,
        JwtService.class,
        CustomUserDetailsService.class,
        FileStorageService.class
})
class MlControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private LeakMlAnalyzer leakMlAnalyzer;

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
        mockMvc.perform(get("/api/ml/model-info"))
                .andExpect(status().isUnauthorized());

        MockMultipartFile jpg = new MockMultipartFile("file", "leak.jpg", "image/jpeg", new byte[]{1, 2, 3});
        mockMvc.perform(multipart("/api/ml/verify-leakage").file(jpg))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void modelInfoReturnsBinaryModelCapabilities() throws Exception {
        when(leakMlAnalyzer.getModelVersion()).thenReturn("aquasentinel-mobilenetv3-binary-v2");
        when(leakMlAnalyzer.supportsSeverityClassification()).thenReturn(false);
        when(leakMlAnalyzer.getSeverityModelNote()).thenReturn("Binary leak classifier loaded.");

        mockMvc.perform(get("/api/ml/model-info")
                        .header("Authorization", bearerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.modelVersion").value("aquasentinel-mobilenetv3-binary-v2"))
                .andExpect(jsonPath("$.supportsSeverityClassification").value(false))
                .andExpect(jsonPath("$.recommendedThreshold").value(0.6));
    }

    @Test
    void verifyLeakageReturnsPredictionAndRejectsInvalidMimeType() throws Exception {
        when(leakMlAnalyzer.analyzeImage(any(byte[].class))).thenReturn(
                new MlAnalysisResult("POSITIVE", 0.87, false, "aquasentinel-mobilenetv3-binary-v2",
                        false, "Binary classifier only.", "1.0,0.0")
        );

        MockMultipartFile validJpg = new MockMultipartFile("file", "pipe.jpg", "image/jpeg", new byte[]{10, 20, 30});
        mockMvc.perform(multipart("/api/ml/verify-leakage")
                        .file(validJpg)
                        .header("Authorization", bearerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verificationStatus").value("POSITIVE"))
                .andExpect(jsonPath("$.positiveProbability").value(0.87))
                .andExpect(jsonPath("$.manualReviewRequired").value(false));

        MockMultipartFile badFile = new MockMultipartFile("file", "notes.txt", "text/plain", "not an image".getBytes());
        mockMvc.perform(multipart("/api/ml/verify-leakage")
                        .file(badFile)
                        .header("Authorization", bearerToken))
                .andExpect(status().isBadRequest());
    }
}
