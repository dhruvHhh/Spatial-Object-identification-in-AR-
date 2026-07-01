import os

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.detector import detect_objects

app = FastAPI(title="AR Vision Assistant API")

# ── CORS ──────────────────────────────────────────────────────────────────────
# Read allowed origin from environment so production can lock it down.
# Falls back to localhost:5173 for local dev.
_cors_origin = os.getenv("BACKEND_CORS_ORIGIN", "http://localhost:5173")
_allowed_origins = [o.strip() for o in _cors_origin.split(",")]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["POST", "GET"],
    allow_headers=["Content-Type"],
)

# ── Max upload size: 10 MB ────────────────────────────────────────────────────
MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB


@app.get("/")
async def home():
    return {
        "status": "running",
        "message": "AR Vision Assistant Backend",
    }


@app.post("/detect")
async def detect(file: UploadFile = File(...)):
    # Validate content type
    if file.content_type and not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=415,
            detail="Unsupported media type. Please upload an image file.",
        )

    image_bytes = await file.read()

    # Guard against oversized uploads
    if len(image_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Image too large. Maximum size is {MAX_IMAGE_BYTES // (1024 * 1024)} MB.",
        )

    try:
        detections = detect_objects(image_bytes)
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail="Object detection failed. Please try again.",
        ) from exc

    return {
        "success": True,
        "detections": detections,
    }
