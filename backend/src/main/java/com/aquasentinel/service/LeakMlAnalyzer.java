package com.aquasentinel.service;

import com.aquasentinel.dto.MlAnalysisResult;

/**
 * Contract for local ML image verification, embedding extraction, and visual similarity scoring.
 */
public interface LeakMlAnalyzer {

    MlAnalysisResult analyzeImage(byte[] imageBytes);

    double cosineSimilarity(String embeddingA, String embeddingB);

    boolean supportsSeverityClassification();

    String getModelVersion();

    String getSeverityModelNote();
}
