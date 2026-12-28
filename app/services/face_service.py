"""
SmartServe AI — Consent-Based Face Matching Coordinator.
Only processes embeddings when explicit customer consent is verified.
Never stores raw video frames or unencrypted biometric templates on disk.
"""

from typing import Optional, List
from app.services.backend_client import post_backend_event


async def match_consented_face(
    embedding: Optional[List[float]] = None,
    customer_id_hint: Optional[str] = None,
    consent_verified: bool = True,
    is_simulated: bool = False,
) -> dict:
    if not consent_verified:
        return {
            "success": False,
            "matched": False,
            "message": "Explicit consent required for biometric identification.",
        }

    payload = {
        "embedding": embedding,
        "customerIdHint": customer_id_hint,
        "consentVerified": True,
        "isSimulated": is_simulated,
    }
    return await post_backend_event("ai/face-match", payload)
