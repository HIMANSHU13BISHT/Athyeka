from typing import List, Optional, Literal
from pydantic import BaseModel, Field


class BoundingBox(BaseModel):
    tracking_id: str
    label: str = "person"
    confidence: float
    x: float
    y: float
    w: float
    h: float


class GestureDetection(BaseModel):
    gesture_type: Literal["WAVING", "RAISED_HAND", "THUMBS_UP"]
    confidence: float
    table_id: str = "T-05"
    confirmed: bool = False
    confirmed_frames: int = 1
    cooldown_active: bool = False


class FrameAnalyzeRequest(BaseModel):
    image_base64: str
    camera_id: str = "CAM-ENTRANCE-01"
    table_id: str = "T-05"
    entry_line_y_ratio: Optional[float] = Field(default=None, ge=0.1, le=0.9)
    simulate_if_unavailable: bool = True


class FrameAnalyzeResponse(BaseModel):
    mode: Literal["yolo_mediapipe", "opencv_fallback", "demo_simulation"]
    detections: List[BoundingBox]
    entry_events: List[dict]
    exit_events: List[dict]
    gesture: Optional[GestureDetection] = None
    total_incoming: int
    total_outgoing: int
    current_occupancy: int
    processing_ms: float


class FaceMatchRequest(BaseModel):
    embedding: Optional[List[float]] = None
    customer_id_hint: Optional[str] = None
    consent_verified: bool = True
    is_simulated: bool = False
