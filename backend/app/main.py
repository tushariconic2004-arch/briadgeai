"""FastAPI entrypoint for SignAI."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routes.chat import router as chat_router
from app.routes.recognition import router as recognition_router

app = FastAPI(
    title="SignAI Backend API",
    version="0.1.0",
    description="Knowledge assistant and constrained ASL gloss planning API for SignAI.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat_router, prefix="/api")
app.include_router(recognition_router, prefix="/api")


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Liveness check used by local dev and deployment health probes."""
    return {"status": "ok", "env": settings.app_env}
