import logging
import uuid
from typing import Literal

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.dependencies.auth import (
    get_current_organization,
    get_optional_current_organization,
)
from app.models.event import Event
from app.models.media_asset import MediaAsset
from app.models.organization import Organization
from app.services.media_service import (
    new_storage_name,
    resolve_storage_path,
    save_image,
    validate_image,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/media", tags=["Media"])

MediaPurpose = Literal[
    "organization_logo",
    "event_banner",
    "event_logo",
    "landing_image",
]


class MediaUploadResponse(BaseModel):
    id: str
    url: str
    content_type: str
    file_size: int


def _read_validated_image(file: UploadFile):
    content = file.file.read(settings.MEDIA_MAX_UPLOAD_BYTES + 1)
    return validate_image(content)


def _event_for_upload(
    db: Session,
    event_id: int | None,
    purpose: MediaPurpose,
    organization_id: int,
) -> Event | None:
    if purpose == "organization_logo":
        if event_id is not None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Organization logos cannot be attached to an event.",
            )
        return None
    if event_id is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="An event is required for this image purpose.",
        )
    event = db.scalar(
        select(Event).where(
            Event.id == event_id,
            Event.organization_id == organization_id,
        )
    )
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found.",
        )
    return event


def _media_url(asset_id: str) -> str:
    return f"/api/media/{asset_id}"


@router.post(
    "",
    response_model=MediaUploadResponse,
    status_code=status.HTTP_201_CREATED,
)
def upload_media(
    file: UploadFile = File(...),
    purpose: MediaPurpose = Form(...),
    event_id: int | None = Form(default=None),
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> MediaUploadResponse:
    """Upload a validated image for the authenticated organization."""
    event = _event_for_upload(db, event_id, purpose, current_organization.id)
    image = _read_validated_image(file)
    asset_id = str(uuid.uuid4())
    storage_name = new_storage_name(image)
    saved_path = save_image(storage_name, image)
    asset = MediaAsset(
        id=asset_id,
        organization_id=current_organization.id,
        event_id=event.id if event else None,
        purpose=purpose,
        storage_name=storage_name,
        content_type=image.content_type,
        file_size=len(image.content),
    )
    db.add(asset)
    if purpose == "organization_logo":
        current_organization.logo_url = _media_url(asset_id)
    elif purpose == "event_banner":
        event.banner_url = _media_url(asset_id)
    elif purpose == "event_logo":
        event.logo_url = _media_url(asset_id)
    try:
        db.commit()
        db.refresh(asset)
    except SQLAlchemyError:
        db.rollback()
        saved_path.unlink(missing_ok=True)
        logger.exception("Could not save uploaded media metadata.")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not save the uploaded image.",
        )
    return MediaUploadResponse(
        id=asset.id,
        url=_media_url(asset.id),
        content_type=asset.content_type,
        file_size=asset.file_size,
    )


@router.put(
    "/{asset_id}",
    response_model=MediaUploadResponse,
    status_code=status.HTTP_200_OK,
)
def replace_media(
    asset_id: str,
    file: UploadFile = File(...),
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> MediaUploadResponse:
    """Replace an image only when it belongs to the authenticated organization."""
    asset = db.scalar(
        select(MediaAsset).where(
            MediaAsset.id == asset_id,
            MediaAsset.organization_id == current_organization.id,
        )
    )
    if asset is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Image not found."
        )

    image = _read_validated_image(file)
    previous_storage_name = asset.storage_name
    storage_name = new_storage_name(image)
    saved_path = save_image(storage_name, image)
    asset.storage_name = storage_name
    asset.content_type = image.content_type
    asset.file_size = len(image.content)
    try:
        db.commit()
        db.refresh(asset)
    except SQLAlchemyError:
        db.rollback()
        saved_path.unlink(missing_ok=True)
        logger.exception("Could not replace uploaded media metadata.")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not replace the uploaded image.",
        )

    old_path = resolve_storage_path(previous_storage_name)
    if old_path is not None:
        old_path.unlink(missing_ok=True)
    return MediaUploadResponse(
        id=asset.id,
        url=_media_url(asset.id),
        content_type=asset.content_type,
        file_size=asset.file_size,
    )


@router.get("/{asset_id}")
def get_media(
    asset_id: str,
    current_organization: Organization | None = Depends(
        get_optional_current_organization
    ),
    db: Session = Depends(get_db),
) -> FileResponse:
    """Serve published event images publicly and all other images to their owner."""
    asset = db.get(MediaAsset, asset_id)
    if asset is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Image not found."
        )

    event = db.get(Event, asset.event_id) if asset.event_id is not None else None
    is_public = event is not None and event.status == "published"
    if not is_public and (
        current_organization is None
        or current_organization.id != asset.organization_id
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Image not found."
        )

    path = resolve_storage_path(asset.storage_name)
    if path is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Image not found."
        )
    return FileResponse(
        path,
        media_type=asset.content_type,
        headers={
            "Cache-Control": (
                "public, max-age=3600" if is_public else "private, no-store"
            ),
            "X-Content-Type-Options": "nosniff",
        },
    )
