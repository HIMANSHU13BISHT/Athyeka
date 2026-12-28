from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    backend_api_url: str = "http://localhost:5000/api"
    ai_service_api_key: str = "smartserve-ai-key"
    demo_mode: bool = True
    yolo_model_path: str = "yolov8n.pt"
    person_confidence_threshold: float = 0.55
    gesture_confidence_threshold: float = 0.72
    gesture_confirmation_frames: int = 4
    gesture_cooldown_seconds: int = 15
    entry_line_y_ratio: float = 0.55
    camera_id: str = "CAM-ENTRANCE-01"

    class Config:
        env_file = ".env"


settings = Settings()
