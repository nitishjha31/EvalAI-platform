from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

from ..config import GEMINI_API_KEY, GEMINI_MODEL
from ..deps import gemini_key_header, get_current_user
from ..evaluator import gemini
from ..models import User

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.get("/status")
def ai_status(user: User = Depends(get_current_user)):
    return {"server_key_configured": bool(GEMINI_API_KEY), "default_model": GEMINI_MODEL}


@router.post("/verify")
def verify(key: Optional[str] = Depends(gemini_key_header), user: User = Depends(get_current_user)):
    """Checks a user's own Gemini key, sent in the X-Gemini-Api-Key header. The key is never stored."""
    if not key:
        raise HTTPException(422, "Send the key in the X-Gemini-Api-Key header.")
    return gemini.verify_key(key)
