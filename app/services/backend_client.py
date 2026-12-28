import httpx
from app.config import settings


async def post_backend_event(path: str, payload: dict) -> dict:
    url = f"{settings.backend_api_url.rstrip('/')}/{path.lstrip('/')}"
    headers = {"x-ai-service-key": settings.ai_service_api_key}
    async with httpx.AsyncClient(timeout=5.0) as client:
        response = await client.post(url, json=payload, headers=headers)
        response.raise_for_status()
        return response.json()
