"""FastAPI entrypoint for SignAI."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database.database import init_db
from app.routes.ai_routes import router as ai_router
from app.routes.chat import router as chat_router
from app.routes.recognition import router as recognition_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="SignAI Backend API",
    version="0.2.0",
    description="Two-hand ASL ML, OpenAI Responses/TTS/STT voice assistant, and ASL avatar gloss API.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ai_router, prefix="/api")
app.include_router(chat_router, prefix="/api")
app.include_router(recognition_router, prefix="/api")


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Liveness check used by local dev and deployment health probes."""
    return {"status": "ok", "env": settings.app_env}
