from typing import Annotated

from fastapi import APIRouter, Depends, Path

from src.routes.dependencies import rate_limit
from src.routes.schemas import TrackPreviewResponse
from src.services.previews.dependencies import get_deezer_service
from src.services.previews.models import IsrcPattern
from src.services.previews.service import DeezerService

router = APIRouter()


@router.get("/{isrc}", dependencies=[rate_limit("120/minute")])
async def get_track_preview(
    isrc: Annotated[str, Path(pattern=IsrcPattern)],
    service: Annotated[DeezerService, Depends(get_deezer_service)],
) -> TrackPreviewResponse:
    return TrackPreviewResponse.model_validate(await service.get_track_preview(isrc))
