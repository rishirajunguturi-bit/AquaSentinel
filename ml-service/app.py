import io
import json
import os
from pathlib import Path

import numpy as np
import onnxruntime as ort
from fastapi import FastAPI, File, HTTPException, UploadFile
from PIL import Image

BASE_DIR = Path(__file__).resolve().parent.parent
VERIFIER_PATH = Path(os.getenv("VERIFIER_MODEL_PATH", BASE_DIR / "dataset" / "aquasentinel_final.onnx"))
EMBEDDING_PATH = Path(os.getenv("EMBEDDING_MODEL_PATH", BASE_DIR / "docs" / "aquasentinel_mobilenetv3.onnx"))
CONFIG_PATH = Path(os.getenv("MODEL_CONFIG_PATH", BASE_DIR / "dataset" / "model_config.json"))

UNCERTAIN_LOW = float(os.getenv("UNCERTAIN_LOW_THRESHOLD", "0.40"))
POSITIVE_DEFAULT = float(os.getenv("POSITIVE_THRESHOLD", "0.60"))

with open(CONFIG_PATH, "r", encoding="utf-8") as f:
    MODEL_CFG = json.load(f)

MODEL_VERSION = MODEL_CFG.get("model_version", "aquasentinel-mobilenetv3-binary-v2")
INPUT_NAME = MODEL_CFG.get("input_tensor_name", "input")
MEAN = np.array(MODEL_CFG.get("normalization_mean", [0.485, 0.456, 0.406]), dtype=np.float32)
STD = np.array(MODEL_CFG.get("normalization_std", [0.229, 0.224, 0.225]), dtype=np.float32)
POSITIVE_THRESHOLD = float(MODEL_CFG.get("recommended_threshold", POSITIVE_DEFAULT))

verifier_session = ort.InferenceSession(str(VERIFIER_PATH), providers=["CPUExecutionProvider"])
embedding_session = ort.InferenceSession(str(EMBEDDING_PATH), providers=["CPUExecutionProvider"])
EMBEDDING_INPUT_NAME = embedding_session.get_inputs()[0].name

app = FastAPI(title="AquaSentinel ML Service")


def preprocess(image_bytes: bytes) -> np.ndarray:
    try:
        img = Image.open(io.BytesIO(image_bytes)).convert("RGB").resize((224, 224), Image.BILINEAR)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image: {exc}")
    arr = np.asarray(img, dtype=np.float32) / 255.0
    arr = (arr - MEAN) / STD
    arr = np.transpose(arr, (2, 0, 1))  # HWC -> CHW
    return np.expand_dims(arr, axis=0)  # [1, 3, 224, 224]


def softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits)
    exp = np.exp(shifted)
    return exp / np.sum(exp)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "modelVersion": MODEL_VERSION,
        "positiveThreshold": POSITIVE_THRESHOLD,
        "uncertainLowThreshold": UNCERTAIN_LOW,
    }


@app.post("/verify")
async def verify(file: UploadFile = File(...)):
    tensor = preprocess(await file.read())
    logits = verifier_session.run(None, {INPUT_NAME: tensor})[0][0]
    probs = softmax(logits)
    positive_prob = float(probs[1])

    if positive_prob >= POSITIVE_THRESHOLD:
        status = "POSITIVE"
        manual_review = False
    elif positive_prob >= UNCERTAIN_LOW:
        status = "UNCERTAIN"
        manual_review = True
    else:
        status = "NEGATIVE"
        manual_review = True

    return {
        "status": status,
        "leakProbability": round(positive_prob, 6),
        "manualReviewRequired": manual_review,
        "modelVersion": MODEL_VERSION,
    }


@app.post("/embed")
async def embed(file: UploadFile = File(...)):
    tensor = preprocess(await file.read())
    vec = embedding_session.run(None, {EMBEDDING_INPUT_NAME: tensor})[0].reshape(-1)
    norm = float(np.linalg.norm(vec))
    if norm > 0:
        vec = vec / norm
    return {
        "embedding": vec.tolist(),
        "dimension": int(vec.shape[0]),
    }
