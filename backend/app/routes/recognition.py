"""Reserved endpoint for optional server-side recognition in later phases.

In v1, MediaPipe hand landmark tracking and initial ASL classification run locally
in the browser so webcam frames are never uploaded by default.
"""

from fastapi import APIRouter

router = APIRouter(tags=["recognition"])


@router.get("/recognition/status")
def recognition_status() -> dict[str, str]:
    """Report recognition mode status."""
    return {
        "mode": "client-first",
        "detail": "Sign recognition runs in the browser in v1; server endpoint reserved for Phase 5+.",
    }
