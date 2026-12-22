"""Task Manager REST API (FastAPI + JWT)."""
import os
from datetime import datetime, timedelta
from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.security import OAuth2PasswordBearer
from pydantic import BaseModel, Field
from passlib.hash import bcrypt
import jwt

app = FastAPI()
SECRET_KEY = os.getenv("SECRET_KEY", "change-me")
oauth2 = OAuth2PasswordBearer(tokenUrl="/auth/login")
TASKS: dict[int, dict] = {}


class TaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    done: bool = False


def current_user(token: str = Depends(oauth2)) -> str:
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=["HS256"])["sub"]
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token")


@app.get("/tasks")
def list_tasks(user: str = Depends(current_user)):
    return [t for t in TASKS.values() if t["owner"] == user]


@app.post("/tasks", status_code=status.HTTP_201_CREATED)
def create_task(body: TaskIn, user: str = Depends(current_user)):
    task_id = len(TASKS) + 1
    TASKS[task_id] = {"id": task_id, "owner": user, **body.model_dump()}
    return TASKS[task_id]


@app.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task_id: int, user: str = Depends(current_user)):
    task = TASKS.get(task_id)
    if not task or task["owner"] != user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Task not found")
    del TASKS[task_id]
