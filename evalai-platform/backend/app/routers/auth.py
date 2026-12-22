from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import User
from ..security import create_token, verify_password
from ..serializers import user_out

router = APIRouter(prefix="/api/auth", tags=["auth"])

DEMO_EMAILS = {"student": "student@evalai.demo", "faculty": "faculty@evalai.demo", "head": "head@evalai.demo"}


class LoginIn(BaseModel):
    email: str
    password: str


class DemoIn(BaseModel):
    role: str


@router.post("/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Incorrect email or password")
    return {"token": create_token(user.id, user.role), "user": user_out(user)}


@router.post("/demo")
def demo_login(body: DemoIn, db: Session = Depends(get_db)):
    email = DEMO_EMAILS.get(body.role)
    if not email:
        raise HTTPException(400, "Unknown demo persona")
    user = db.scalar(select(User).where(User.email == email))
    if not user:
        raise HTTPException(404, "Demo data not found. Restart the backend to re-seed.")
    return {"token": create_token(user.id, user.role), "user": user_out(user)}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return user_out(user)
