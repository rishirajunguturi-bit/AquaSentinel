package com.aquasentinel.dto;

/**
 * Outcome of running the local ONNX water-leak verification and image-embedding models.
 */
public record MlAnalysisResult(
        String verificationStatus,
        double positiveProbability,
        boolean manualReviewRequired,
        String modelVersion,
        boolean supportsSeverityClassification,
        String severityModelNote,
        String embeddingVector
) {
}
