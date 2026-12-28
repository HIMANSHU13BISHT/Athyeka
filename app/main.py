import base64
import time
import cv2
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.models import (
    FaceMatchRequest,
    FrameAnalyzeRequest,
    FrameAnalyzeResponse,
)
from app.services.backend_client import post_backend_event
from app.services.detector import PersonDetectorTracker
from app.services.face_service import match_consented_face
from app.services.gesture import GestureRecognizer

app = FastAPI(
    title="SmartServe AI Vision Service",
    version="1.0.0",
    description="YOLO person detection & tracking, MediaPipe gesture recognition, and consent-based face matching.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

detector = PersonDetectorTracker()
gesture_recognizer = GestureRecognizer()


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "smartserve-ai-service",
        "detector_mode": detector.mode,
        "mediapipe_available": gesture_recognizer.available,
        "demo_mode": settings.demo_mode,
        "total_incoming": detector.total_incoming,
        "total_outgoing": detector.total_outgoing,
        "current_occupancy": detector.current_occupancy,
    }


@app.post("/analyze-frame", response_model=FrameAnalyzeResponse)
async def analyze_frame(req: FrameAnalyzeRequest):
    t0 = time.perf_counter()
    try:
        raw = req.image_base64.split(",")[-1]
        img_bytes = base64.b64decode(raw)
        arr = np.frombuffer(img_bytes, dtype=np.uint8)
        frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if frame is None:
            raise ValueError("Invalid image payload")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to decode image frame: {exc}") from exc

    line_ratio = req.entry_line_y_ratio or settings.entry_line_y_ratio
    detections, entry_events, exit_events = detector.process_frame(frame, line_ratio)
    gesture = gesture_recognizer.process_frame(frame, req.table_id)

    # Forward confirmed entry/exit events to Node.js backend
    for evt in entry_events + exit_events:
        try:
            await post_backend_event(
                "ai/detection-events",
                {
                    "eventType": evt["eventType"],
                    "trackingId": evt["trackingId"],
                    "cameraId": req.camera_id,
                    "confidence": evt["confidence"],
                    "isSimulated": evt.get("isSimulated", False),
                },
            )
        except Exception:
            pass

    if gesture and gesture.confirmed:
        try:
            await post_backend_event(
                "ai/gesture-events",
                {
                    "gestureType": gesture.gesture_type,
                    "tableId": req.table_id,
                    "cameraId": req.camera_id,
                    "confidence": gesture.confidence,
                    "confirmedFrames": gesture.confirmed_frames,
                    "isSimulated": False,
                },
            )
        except Exception:
            pass

    processing_ms = round((time.perf_counter() - t0) * 1000, 1)

    return FrameAnalyzeResponse(
        mode=detector.mode,  # type: ignore[arg-type]
        detections=detections,
        entry_events=entry_events,
        exit_events=exit_events,
        gesture=gesture,
        total_incoming=detector.total_incoming,
        total_outgoing=detector.total_outgoing,
        current_occupancy=detector.current_occupancy,
        processing_ms=processing_ms,
    )


@app.post("/face-match")
async def face_match(req: FaceMatchRequest):
    return await match_consented_face(
        embedding=req.embedding,
        customer_id_hint=req.customer_id_hint,
        consent_verified=req.consent_verified,
        is_simulated=req.is_simulated,
    )


@app.post("/reset-counts")
async def reset_counts():
    detector.reset_counts()
    return {"status": "ok", "total_incoming": 0, "total_outgoing": 0, "current_occupancy": 0}
