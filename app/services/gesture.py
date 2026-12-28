import time
from typing import Dict, Optional
import numpy as np
from app.config import settings
from app.models import GestureDetection


class GestureRecognizer:
    """
    MediaPipe Hands gesture recognizer with:
    - Confidence threshold
    - Temporal validation across consecutive frames
    - Cooldown timer per (table_id, gesture_type) to avoid duplicate alerts
    Supports: WAVING, RAISED_HAND, THUMBS_UP
    """

    def __init__(self) -> None:
        self.hands = None
        self.available = False
        self.frame_streaks: Dict[str, int] = {}
        self.last_triggered: Dict[str, float] = {}
        self._load_mediapipe()

    def _load_mediapipe(self) -> None:
        try:
            import mediapipe as mp  # type: ignore

            self.hands = mp.solutions.hands.Hands(
                static_image_mode=False,
                max_num_hands=2,
                min_detection_confidence=settings.gesture_confidence_threshold,
                min_tracking_confidence=0.6,
            )
            self.available = True
        except Exception:
            self.hands = None
            self.available = False

    def _classify_landmarks(self, landmarks) -> Optional[tuple]:
        wrist = landmarks[0]
        thumb_tip = landmarks[4]
        index_tip, index_pip = landmarks[8], landmarks[6]
        middle_tip, middle_pip = landmarks[12], landmarks[10]
        ring_tip, ring_pip = landmarks[16], landmarks[14]
        pinky_tip, pinky_pip = landmarks[20], landmarks[18]

        extended_fingers = sum(
            [
                index_tip.y < index_pip.y,
                middle_tip.y < middle_pip.y,
                ring_tip.y < ring_pip.y,
                pinky_tip.y < pinky_pip.y,
            ]
        )

        # Thumbs up: thumb extended above wrist, other fingers curled
        if thumb_tip.y < wrist.y - 0.1 and extended_fingers == 0:
            return ("THUMBS_UP", 0.90)

        # Open raised palm / waving
        if extended_fingers >= 4 and wrist.y < 0.7:
            return ("RAISED_HAND", 0.86)

        if extended_fingers >= 3:
            return ("WAVING", 0.82)

        return None

    def process_frame(self, frame: np.ndarray, table_id: str) -> Optional[GestureDetection]:
        if not self.available or self.hands is None:
            return None

        import cv2

        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        result = self.hands.process(rgb)
        if not result.multi_hand_landmarks:
            return None

        classification = self._classify_landmarks(result.multi_hand_landmarks[0].landmark)
        if not classification:
            return None

        gesture_type, confidence = classification
        if confidence < settings.gesture_confidence_threshold:
            return None

        streak_key = f"{table_id}:{gesture_type}"
        self.frame_streaks[streak_key] = self.frame_streaks.get(streak_key, 0) + 1
        streak = self.frame_streaks[streak_key]

        now = time.time()
        last_time = self.last_triggered.get(streak_key, 0.0)
        cooldown_active = (now - last_time) < settings.gesture_cooldown_seconds
        confirmed = streak >= settings.gesture_confirmation_frames and not cooldown_active

        if confirmed:
            self.last_triggered[streak_key] = now
            self.frame_streaks[streak_key] = 0

        return GestureDetection(
            gesture_type=gesture_type,
            confidence=confidence,
            table_id=table_id,
            confirmed=confirmed,
            confirmed_frames=streak,
            cooldown_active=cooldown_active,
        )
