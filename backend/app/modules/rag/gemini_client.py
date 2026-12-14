from typing import Optional
import httpx

from app.core.config import settings


class GeminiUnavailableError(RuntimeError):
    """Raised when Gemini API is unconfigured or returns an error."""


def is_gemini_configured() -> bool:
    return bool(settings.gemini_api_key and settings.gemini_api_key.strip())


def embed_text_with_gemini(text: str) -> Optional[list[float]]:
    """Generate an embedding vector via Gemini REST API. Returns None if unavailable."""
    if not is_gemini_configured():
        return None
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.gemini_embed_model}:embedContent?key={settings.gemini_api_key.strip()}"
    )
    payload = {
        "model": f"models/{settings.gemini_embed_model}",
        "content": {"parts": [{"text": text[:4000]}]},
    }
    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            values = data.get("embedding", {}).get("values")
            if isinstance(values, list) and values:
                return [float(x) for x in values]
    except Exception:
        return None
    return None


def generate_grounded_answer(system_prompt: str, user_prompt: str) -> str:
    """Call Gemini generateContent REST API with strict timeout and error handling."""
    if not is_gemini_configured():
        raise GeminiUnavailableError("Gemini API key is not configured.")

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.gemini_model}:generateContent?key={settings.gemini_api_key.strip()}"
    )
    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.1,
            "maxOutputTokens": 600,
        },
    }
    try:
        with httpx.Client(timeout=12.0) as client:
            resp = client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                raise GeminiUnavailableError("No candidates returned from Gemini.")
            parts = candidates[0].get("content", {}).get("parts") or []
            text_parts = [p.get("text", "") for p in parts if p.get("text")]
            answer = "\n".join(text_parts).strip()
            if not answer:
                raise GeminiUnavailableError("Empty response from Gemini.")
            return answer
    except GeminiUnavailableError:
        raise
    except Exception as exc:
        raise GeminiUnavailableError(f"Gemini request failed: {exc.__class__.__name__}") from exc
