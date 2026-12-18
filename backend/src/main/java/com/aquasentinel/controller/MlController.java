package com.aquasentinel.controller;

import com.aquasentinel.dto.MlAnalysisResult;
import com.aquasentinel.service.FileStorageService;
import com.aquasentinel.service.LeakMlAnalyzer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;

@RestController
@RequestMapping("/api/ml")
public class MlController {

    private final LeakMlAnalyzer leakMlAnalyzer;
    private final FileStorageService fileStorageService;

    @Value("${app.ml.positive-threshold:0.60}")
    private double positiveThreshold;

    @Value("${app.ml.uncertain-low-threshold:0.40}")
    private double uncertainLowThreshold;

    public MlController(LeakMlAnalyzer leakMlAnalyzer, FileStorageService fileStorageService) {
        this.leakMlAnalyzer = leakMlAnalyzer;
        this.fileStorageService = fileStorageService;
    }

    @GetMapping("/model-info")
    public ResponseEntity<Map<String, Object>> modelInfo() {
        return ResponseEntity.ok(Map.of(
                "modelVersion", leakMlAnalyzer.getModelVersion(),
                "architecture", "MobileNetV3-Small",
                "supportsSeverityClassification", leakMlAnalyzer.supportsSeverityClassification(),
                "severityModelNote", leakMlAnalyzer.getSeverityModelNote(),
                "recommendedThreshold", positiveThreshold,
                "uncertainLowThreshold", uncertainLowThreshold
        ));
    }

    @PostMapping("/verify-leakage")
    public ResponseEntity<MlAnalysisResult> verifyLeakage(@RequestParam("file") MultipartFile file) throws IOException {
        fileStorageService.validateImage(file);
        return ResponseEntity.ok(leakMlAnalyzer.analyzeImage(file.getBytes()));
    }
}
