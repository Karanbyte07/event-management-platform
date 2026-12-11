from dataclasses import dataclass
from io import BytesIO
import re
import uuid
import warnings
from pathlib import Path

from fastapi import HTTPException, status
from PIL import Image, UnidentifiedImageError

from app.core.config import settings

_SUPPORTED_FORMATS = {
    "JPEG": ("image/jpeg", ".jpg"),
    "PNG": ("image/png", ".png"),
    "WEBP": ("image/webp", ".webp"),
}
_STORAGE_NAME_RE = re.compile(r"^[0-9a-f]{32}\.(?:jpg|png|webp)$")


@dataclass(frozen=True)
class ValidatedImage:
    content: bytes
    content_type: str
    extension: str


def validate_image(content: bytes) -> ValidatedImage:
    if not content:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="The uploaded image is empty.",
        )
    if len(content) > settings.MEDIA_MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Image exceeds the maximum upload size.",
        )

    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            image = Image.open(BytesIO(content))
            image_format = image.format
            width, height = image.size
            if image_format not in _SUPPORTED_FORMATS:
                raise HTTPException(
                    status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                    detail="Only PNG, JPEG, and WebP images are supported.",
                )
            if width <= 0 or height <= 0 or width * height > settings.MEDIA_MAX_IMAGE_PIXELS:
                raise HTTPException(
                    status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    detail="Image dimensions exceed the supported limit.",
                )
            image.load()
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, Image.DecompressionBombWarning, SyntaxError) as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="The uploaded file is not a valid supported image.",
        ) from exc

    content_type, extension = _SUPPORTED_FORMATS[image_format]
    return ValidatedImage(content, content_type, extension)


def new_storage_name(image: ValidatedImage) -> str:
    return f"{uuid.uuid4().hex}{image.extension}"


def save_image(storage_name: str, image: ValidatedImage) -> Path:
    if not _STORAGE_NAME_RE.fullmatch(storage_name):
        raise ValueError("Invalid generated media storage name.")

    directory = settings.media_directory.resolve()
    directory.mkdir(parents=True, exist_ok=True)
    target = (directory / storage_name).resolve()
    if target.parent != directory:
        raise ValueError("Media path resolves outside the configured directory.")

    temporary = directory / f".{uuid.uuid4().hex}.tmp"
    try:
        temporary.write_bytes(image.content)
        temporary.replace(target)
    finally:
        temporary.unlink(missing_ok=True)
    return target


def resolve_storage_path(storage_name: str) -> Path | None:
    if not _STORAGE_NAME_RE.fullmatch(storage_name):
        return None
    directory = settings.media_directory.resolve()
    path = (directory / storage_name).resolve()
    if path.parent != directory or not path.is_file():
        return None
    return path
