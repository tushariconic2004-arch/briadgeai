"""ML dataset collection, model training, evaluation, and prediction routes."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services import ml_service

router = APIRouter(tags=["recognition"])


class LandmarkFramePayload(BaseModel):
    left: list[list[float]] | None = None
    right: list[list[float]] | None = None


class AddGestureRequest(BaseModel):
    category: Literal["alphabet", "numbers", "dynamic_signs"]
    label: str = Field(..., min_length=1, max_length=40)


class CollectSampleRequest(BaseModel):
    category: Literal["alphabet", "numbers", "dynamic_signs"]
    label: str = Field(..., min_length=1, max_length=40)
    frames: list[LandmarkFramePayload] = Field(..., min_length=1, max_length=120)
    signer_id: str = Field(default="browser_user", min_length=1, max_length=40)
    handedness: str = Field(default="Both", max_length=20)


class TrainAlphabetRequest(BaseModel):
    epochs: int = Field(default=120, ge=10, le=500)
    include_numbers: bool = True


class TrainDynamicRequest(BaseModel):
    epochs: int = Field(default=85, ge=10, le=400)


class PredictStaticRequest(BaseModel):
    left: list[list[float]] | None = None
    right: list[list[float]] | None = None


class PredictDynamicRequest(BaseModel):
    frames: list[LandmarkFramePayload] = Field(..., min_length=1, max_length=120)


@router.get("/recognition/status")
def recognition_status() -> dict:
    status = ml_service.get_gestures_and_status()
    return {
        "mode": "hybrid-ml",
        "detail": "Two-hand MediaPipe landmarks feed trained MLP (static) + GRU (dynamic) models.",
        "models": status["models"],
    }


@router.get("/ml/gestures")
def list_gestures() -> dict:
    return ml_service.get_gestures_and_status()


@router.post("/ml/gestures")
def create_gesture(payload: AddGestureRequest) -> dict:
    try:
        return ml_service.add_custom_gesture(payload.category, payload.label)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/ml/dataset/collect")
def collect_sample(payload: CollectSampleRequest) -> dict:
    try:
        frames = [f.model_dump() for f in payload.frames]
        return ml_service.record_landmark_sample(
            category=payload.category,
            label=payload.label,
            frames=frames,
            signer_id=payload.signer_id,
            handedness=payload.handedness,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/ml/train/alphabet")
def train_alphabet_endpoint(payload: TrainAlphabetRequest) -> dict:
    try:
        return ml_service.train_alphabet(
            epochs=payload.epochs,
            include_numbers=payload.include_numbers,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/ml/train/dynamic")
def train_dynamic_endpoint(payload: TrainDynamicRequest) -> dict:
    try:
        return ml_service.train_dynamic(epochs=payload.epochs)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/ml/evaluate")
def evaluate_models_endpoint() -> dict:
    return ml_service.evaluate_models()


@router.post("/ml/predict/static")
def predict_static_endpoint(payload: PredictStaticRequest) -> dict:
    return ml_service.predictor.predict_static(payload.left, payload.right)


@router.post("/ml/predict/dynamic")
def predict_dynamic_endpoint(payload: PredictDynamicRequest) -> dict:
    frames = [f.model_dump() for f in payload.frames]
    return ml_service.predictor.predict_dynamic(frames)


@router.get("/ml/models/export/{model_kind}")
def export_model_endpoint(model_kind: Literal["alphabet", "dynamic"]) -> dict:
    data = ml_service.export_model_payload(model_kind)
    if data is None:
        raise HTTPException(status_code=404, detail=f"{model_kind} model has not been trained yet.")
    return data
