package com.aquasentinel.service;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtException;
import ai.onnxruntime.OrtSession;
import com.aquasentinel.dto.MlAnalysisResult;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.nio.FloatBuffer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Map;

/**
 * In-process ONNX Runtime inference using the trained MobileNetV3 verifier and embedding models.
 */
@Service
public class OnnxLeakMlService implements LeakMlAnalyzer {

    private static final Logger log = LoggerFactory.getLogger(OnnxLeakMlService.class);
    private static final int TARGET_SIZE = 224;

    private final String verifierModelPath;
    private final String embeddingModelPath;
    private final String configPath;
    private final double uncertainLowThreshold;
    private final double positiveThresholdDefault;

    private OrtEnvironment env;
    private OrtSession verifierSession;
    private OrtSession embeddingSession;

    private String modelVersion = "aquasentinel-mobilenetv3-binary-v2";
    private String inputTensorName = "input";
    private double positiveThreshold = 0.60;
    private float[] normMean = new float[]{0.485f, 0.456f, 0.406f};
    private float[] normStd = new float[]{0.229f, 0.224f, 0.225f};
    private String embeddingInputName = "input_image";

    public OnnxLeakMlService(
            @Value("${app.ml.verifier-model-path:../dataset/aquasentinel_final.onnx}") String verifierModelPath,
            @Value("${app.ml.embedding-model-path:../aquasentinel_mobilenetv3.onnx}") String embeddingModelPath,
            @Value("${app.ml.config-path:../dataset/model_config.json}") String configPath,
            @Value("${app.ml.uncertain-low-threshold:0.40}") double uncertainLowThreshold,
            @Value("${app.ml.positive-threshold:0.60}") double positiveThresholdDefault) {
        this.verifierModelPath = verifierModelPath;
        this.embeddingModelPath = embeddingModelPath;
        this.configPath = configPath;
        this.uncertainLowThreshold = uncertainLowThreshold;
        this.positiveThreshold = positiveThresholdDefault;
        this.positiveThresholdDefault = positiveThresholdDefault;
    }

    @PostConstruct
    public void init() {
        loadModelConfig();
        try {
            this.env = OrtEnvironment.getEnvironment();
            Path verifier = resolveExistingPath(verifierModelPath, "dataset/aquasentinel_final.onnx");
            if (verifier != null) {
                this.verifierSession = env.createSession(verifier.toAbsolutePath().toString(), new OrtSession.SessionOptions());
                log.info("Loaded leakage verification ONNX model from {}", verifier.toAbsolutePath());
            } else {
                log.warn("Leakage verification ONNX model not found at {}", verifierModelPath);
            }

            Path embedder = resolveExistingPath(embeddingModelPath, "aquasentinel_mobilenetv3.onnx");
            if (embedder != null) {
                this.embeddingSession = env.createSession(embedder.toAbsolutePath().toString(), new OrtSession.SessionOptions());
                if (!embeddingSession.getInputNames().isEmpty()) {
                    this.embeddingInputName = embeddingSession.getInputNames().iterator().next();
                }
                log.info("Loaded embedding ONNX model from {}", embedder.toAbsolutePath());
            } else {
                log.warn("Embedding ONNX model not found at {}", embeddingModelPath);
            }
        } catch (Exception ex) {
            log.error("Failed to initialize ONNX Runtime sessions: {}", ex.getMessage(), ex);
        }
    }

    @PreDestroy
    public void close() {
        try {
            if (verifierSession != null) verifierSession.close();
            if (embeddingSession != null) embeddingSession.close();
        } catch (Exception ignored) {
        }
    }

    @Override
    public MlAnalysisResult analyzeImage(byte[] imageBytes) {
        if (imageBytes == null || imageBytes.length == 0 || verifierSession == null) {
            return new MlAnalysisResult(
                    "UNCERTAIN",
                    0.0,
                    true,
                    modelVersion,
                    false,
                    getSeverityModelNote(),
                    null
            );
        }

        BufferedImage resized = decodeAndResize(imageBytes);
        if (resized == null) {
            return new MlAnalysisResult(
                    "UNCERTAIN",
                    0.0,
                    true,
                    modelVersion,
                    false,
                    getSeverityModelNote(),
                    null
            );
        }

        double positiveProb = runVerifier(resized);
        double roundedProb = Math.round(positiveProb * 10000.0) / 10000.0;
        String status;
        boolean manualReview;
        if (roundedProb >= positiveThreshold) {
            status = "POSITIVE";
            manualReview = false;
        } else if (roundedProb >= uncertainLowThreshold) {
            status = "UNCERTAIN";
            manualReview = true;
        } else {
            status = "NEGATIVE";
            manualReview = true;
        }

        String embedding = embeddingSession != null ? serializeEmbedding(runEmbedding(resized)) : null;

        return new MlAnalysisResult(
                status,
                roundedProb,
                manualReview,
                modelVersion,
                false,
                getSeverityModelNote(),
                embedding
        );
    }

    @Override
    public double cosineSimilarity(String embeddingA, String embeddingB) {
        if (embeddingA == null || embeddingA.isBlank() || embeddingB == null || embeddingB.isBlank()) {
            return 0.0;
        }
        String[] partsA = embeddingA.split(",");
        String[] partsB = embeddingB.split(",");
        int len = Math.min(partsA.length, partsB.length);
        if (len == 0) return 0.0;

        double dot = 0.0;
        double normA = 0.0;
        double normB = 0.0;
        for (int i = 0; i < len; i++) {
            try {
                double a = Double.parseDouble(partsA[i]);
                double b = Double.parseDouble(partsB[i]);
                dot += a * b;
                normA += a * a;
                normB += b * b;
            } catch (NumberFormatException ignored) {
            }
        }
        if (normA <= 0.0 || normB <= 0.0) return 0.0;
        return Math.max(0.0, Math.min(1.0, dot / (Math.sqrt(normA) * Math.sqrt(normB))));
    }

    @Override
    public boolean supportsSeverityClassification() {
        return false;
    }

    @Override
    public String getModelVersion() {
        return modelVersion;
    }

    @Override
    public String getSeverityModelNote() {
        return "Dataset model (" + modelVersion + ") is trained for binary POSITIVE/NEGATIVE leakage verification only; using rule-based triage suggestion with coordinator override.";
    }

    private double runVerifier(BufferedImage image) {
        float[] nchw = new float[3 * TARGET_SIZE * TARGET_SIZE];
        int plane = TARGET_SIZE * TARGET_SIZE;
        for (int y = 0; y < TARGET_SIZE; y++) {
            for (int x = 0; x < TARGET_SIZE; x++) {
                int rgb = image.getRGB(x, y);
                float r = ((rgb >> 16) & 0xFF) / 255.0f;
                float g = ((rgb >> 8) & 0xFF) / 255.0f;
                float b = (rgb & 0xFF) / 255.0f;
                int idx = y * TARGET_SIZE + x;
                nchw[idx] = (r - normMean[0]) / normStd[0];
                nchw[plane + idx] = (g - normMean[1]) / normStd[1];
                nchw[2 * plane + idx] = (b - normMean[2]) / normStd[2];
            }
        }

        try (OnnxTensor tensor = OnnxTensor.createTensor(env, FloatBuffer.wrap(nchw), new long[]{1, 3, TARGET_SIZE, TARGET_SIZE});
             OrtSession.Result result = verifierSession.run(Map.of(inputTensorName, tensor))) {
            float[][] logits = (float[][]) result.get(0).getValue();
            float l0 = logits[0][0];
            float l1 = logits[0][1];
            double max = Math.max(l0, l1);
            double e0 = Math.exp(l0 - max);
            double e1 = Math.exp(l1 - max);
            return e1 / (e0 + e1);
        } catch (OrtException ex) {
            throw new IllegalStateException("ONNX leakage verification failed", ex);
        }
    }

    private float[] runEmbedding(BufferedImage image) {
        float[] nhwc = new float[TARGET_SIZE * TARGET_SIZE * 3];
        int pos = 0;
        for (int y = 0; y < TARGET_SIZE; y++) {
            for (int x = 0; x < TARGET_SIZE; x++) {
                int rgb = image.getRGB(x, y);
                nhwc[pos++] = (float) ((rgb >> 16) & 0xFF);
                nhwc[pos++] = (float) ((rgb >> 8) & 0xFF);
                nhwc[pos++] = (float) (rgb & 0xFF);
            }
        }

        try (OnnxTensor tensor = OnnxTensor.createTensor(env, FloatBuffer.wrap(nhwc), new long[]{1, TARGET_SIZE, TARGET_SIZE, 3});
             OrtSession.Result result = embeddingSession.run(Map.of(embeddingInputName, tensor))) {
            float[][] vec = (float[][]) result.get(0).getValue();
            return vec[0];
        } catch (OrtException ex) {
            throw new IllegalStateException("ONNX embedding extraction failed", ex);
        }
    }

    private String serializeEmbedding(float[] vec) {
        StringBuilder sb = new StringBuilder(vec.length * 10);
        for (int i = 0; i < vec.length; i++) {
            if (i > 0) sb.append(',');
            sb.append(String.format(Locale.ROOT, "%.5f", vec[i]));
        }
        return sb.toString();
    }

    private BufferedImage decodeAndResize(byte[] bytes) {
        try {
            BufferedImage current = ImageIO.read(new ByteArrayInputStream(bytes));
            if (current == null) return null;

            int w = current.getWidth();
            int h = current.getHeight();
            // Step down cleanly by halves for crisp anti-aliased downscaling to 224x224.
            while (w > TARGET_SIZE * 2 || h > TARGET_SIZE * 2) {
                int nextW = Math.max(TARGET_SIZE, w / 2);
                int nextH = Math.max(TARGET_SIZE, h / 2);
                BufferedImage step = new BufferedImage(nextW, nextH, BufferedImage.TYPE_INT_RGB);
                Graphics2D g = step.createGraphics();
                g.setColor(Color.WHITE);
                g.fillRect(0, 0, nextW, nextH);
                g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
                g.drawImage(current, 0, 0, nextW, nextH, null);
                g.dispose();
                current = step;
                w = nextW;
                h = nextH;
            }

            BufferedImage resized = new BufferedImage(TARGET_SIZE, TARGET_SIZE, BufferedImage.TYPE_INT_RGB);
            Graphics2D g = resized.createGraphics();
            g.setColor(Color.WHITE);
            g.fillRect(0, 0, TARGET_SIZE, TARGET_SIZE);
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.drawImage(current, 0, 0, TARGET_SIZE, TARGET_SIZE, null);
            g.dispose();
            return resized;
        } catch (Exception ex) {
            return null;
        }
    }

    private void loadModelConfig() {
        Path cfg = resolveExistingPath(configPath, "dataset/model_config.json");
        if (cfg == null) return;
        try {
            JsonNode root = new ObjectMapper().readTree(Files.readString(cfg));
            if (root.hasNonNull("model_version")) modelVersion = root.get("model_version").asText();
            if (root.hasNonNull("input_tensor_name")) inputTensorName = root.get("input_tensor_name").asText();
            if (root.hasNonNull("recommended_threshold")) {
                positiveThreshold = root.get("recommended_threshold").asDouble(positiveThresholdDefault);
            }
            if (root.has("normalization_mean") && root.get("normalization_mean").size() == 3) {
                for (int i = 0; i < 3; i++) {
                    normMean[i] = (float) root.get("normalization_mean").get(i).asDouble();
                }
            }
            if (root.has("normalization_std") && root.get("normalization_std").size() == 3) {
                for (int i = 0; i < 3; i++) {
                    normStd[i] = (float) root.get("normalization_std").get(i).asDouble();
                }
            }
        } catch (Exception ex) {
            log.warn("Could not parse model_config.json at {}: {}", cfg, ex.getMessage());
        }
    }

    private Path resolveExistingPath(String configured, String repoRelativeFallback) {
        if (configured != null && !configured.isBlank()) {
            Path p = Path.of(configured);
            if (Files.isRegularFile(p)) return p;
        }
        Path direct = Path.of(repoRelativeFallback);
        if (Files.isRegularFile(direct)) return direct;
        Path parent = Path.of("..").resolve(repoRelativeFallback);
        if (Files.isRegularFile(parent)) return parent;
        return null;
    }
}
