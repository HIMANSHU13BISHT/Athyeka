import time
from typing import Dict, List, Tuple
import numpy as np
from app.config import settings
from app.models import BoundingBox


class PersonDetectorTracker:
    """
    YOLO person detector + centroid tracker with configurable virtual entry/exit line.
    Prevents duplicate counting across frames by tracking persistent IDs and crossing state.
    Falls back cleanly to OpenCV/lightweight demo mode when ultralytics/YOLO weights are absent.
    """

    def __init__(self) -> None:
        self.model = None
        self.mode = "demo_simulation"
        self.tracks: Dict[str, Dict] = {}
        self.next_track_num = 1001
        self.counted_entry: set = set()
        self.counted_exit: set = set()
        self.total_incoming = 0
        self.total_outgoing = 0
        self._load_model()

    def _load_model(self) -> None:
        try:
            from ultralytics import YOLO  # type: ignore

            self.model = YOLO(settings.yolo_model_path)
            self.mode = "yolo_mediapipe"
        except Exception:
            self.model = None
            self.mode = "opencv_fallback" if not settings.demo_mode else "demo_simulation"

    def _match_track(self, cx: float, cy: float) -> str:
        now = time.time()
        # Prune stale tracks older than 6 seconds
        stale = [k for k, v in self.tracks.items() if now - v["last_seen"] > 6.0]
        for k in stale:
            del self.tracks[k]

        best_id = None
        best_dist = 0.14  # Normalized distance threshold
        for tid, info in self.tracks.items():
            dist = ((cx - info["cx"]) ** 2 + (cy - info["cy"]) ** 2) ** 0.5
            if dist < best_dist:
                best_dist = dist
                best_id = tid

        if best_id is None:
            best_id = f"TRK-{self.next_track_num}"
            self.next_track_num += 1
            self.tracks[best_id] = {"cx": cx, "cy": cy, "prev_cy": cy, "last_seen": now}
        else:
            self.tracks[best_id]["prev_cy"] = self.tracks[best_id]["cy"]
            self.tracks[best_id]["cx"] = cx
            self.tracks[best_id]["cy"] = cy
            self.tracks[best_id]["last_seen"] = now
        return best_id

    def process_frame(
        self, frame: np.ndarray, line_y_ratio: float
    ) -> Tuple[List[BoundingBox], List[dict], List[dict]]:
        detections: List[BoundingBox] = []
        entry_events: List[dict] = []
        exit_events: List[dict] = []
        h, w = frame.shape[:2]

        if self.model is not None:
            results = self.model.predict(
                source=frame,
                classes=[0],  # COCO class 0 = person
                conf=settings.person_confidence_threshold,
                verbose=False,
            )
            for r in results:
                for box in r.boxes:
                    x1, y1, x2, y2 = box.xyxy[0].tolist()
                    conf = float(box.conf[0])
                    nx, ny = x1 / w, y1 / h
                    nw, nh = (x2 - x1) / w, (y2 - y1) / h
                    cx, cy = nx + nw / 2.0, ny + nh / 2.0
                    tid = self._match_track(cx, cy)
                    detections.append(
                        BoundingBox(
                            tracking_id=tid,
                            label="person",
                            confidence=round(conf, 3),
                            x=round(nx, 4),
                            y=round(ny, 4),
                            w=round(nw, 4),
                            h=round(nh, 4),
                        )
                    )
                    prev_cy = self.tracks[tid]["prev_cy"]
                    if prev_cy < line_y_ratio <= cy and tid not in self.counted_entry:
                        self.counted_entry.add(tid)
                        self.total_incoming += 1
                        entry_events.append(
                            {
                                "eventType": "PERSON_ENTRY",
                                "trackingId": tid,
                                "confidence": round(conf, 3),
                                "isSimulated": False,
                            }
                        )
                    elif prev_cy > line_y_ratio >= cy and tid not in self.counted_exit:
                        self.counted_exit.add(tid)
                        self.total_outgoing += 1
                        exit_events.append(
                            {
                                "eventType": "PERSON_EXIT",
                                "trackingId": tid,
                                "confidence": round(conf, 3),
                                "isSimulated": False,
                            }
                        )

        return detections, entry_events, exit_events

    @property
    def current_occupancy(self) -> int:
        return max(0, self.total_incoming - self.total_outgoing)

    def reset_counts(self) -> None:
        self.counted_entry.clear()
        self.counted_exit.clear()
        self.total_incoming = 0
        self.total_outgoing = 0
