package com.aquasentinel.service;

import com.aquasentinel.dto.MlAnalysisResult;
import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class OnnxLeakMlServiceTest {

    @Test
    void runsRealOnnxInferenceForLeakVerificationAndVisualSimilarity() throws Exception {
        OnnxLeakMlService service = new OnnxLeakMlService(
                "../dataset/aquasentinel_final.onnx",
                "../docs/aquasentinel_mobilenetv3.onnx",
                "../dataset/model_config.json",
                0.40,
                0.60
        );
        service.init();
        try {
            byte[] docImage = Files.readAllBytes(Path.of("uploads/47ce250b-b103-494f-a16b-5b515562e38a.png"));
            byte[] portraitImage = Files.readAllBytes(Path.of("../frontend/src/assets/hero-team.jpg"));

            MlAnalysisResult docResult = service.analyzeImage(docImage);
            MlAnalysisResult portraitResult = service.analyzeImage(portraitImage);
            MlAnalysisResult invalidBytesResult = service.analyzeImage(new byte[]{1, 2, 3, 4});

            assertEquals("aquasentinel-mobilenetv3-binary-v2", docResult.modelVersion());
            assertFalse(docResult.supportsSeverityClassification());
            assertTrue(Set.of("POSITIVE", "NEGATIVE", "UNCERTAIN").contains(docResult.verificationStatus()));
            assertEquals("NEGATIVE", portraitResult.verificationStatus());
            assertTrue(portraitResult.manualReviewRequired());
            assertTrue(portraitResult.positiveProbability() >= 0.0 && portraitResult.positiveProbability() < 0.40);

            assertEquals("UNCERTAIN", invalidBytesResult.verificationStatus());
            assertTrue(invalidBytesResult.manualReviewRequired());

            assertNotNull(docResult.embeddingVector());
            assertEquals(576, docResult.embeddingVector().split(",").length);
            assertNotNull(portraitResult.embeddingVector());
            assertEquals(1.0, service.cosineSimilarity(docResult.embeddingVector(), docResult.embeddingVector()), 0.01);
            assertTrue(service.cosineSimilarity(docResult.embeddingVector(), portraitResult.embeddingVector()) < 0.85);
        } finally {
            service.close();
        }
    }
}
