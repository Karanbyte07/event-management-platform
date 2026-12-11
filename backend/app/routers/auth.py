"""Organization authentication routes.

Access tokens issued here are stateless JWTs. Client logout is handled by
discarding the stored access token on the frontend; a token revocation list or
blacklist can be introduced later if immediate server-side invalidation is
required.
"""

import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token, hash_password, verify_password
from app.db.session import get_db
from app.dependencies.auth import get_current_organization
from app.models.media_asset import MediaAsset
from app.models.organization import Organization
from app.schemas.auth import (
    OrganizationLogin,
    OrganizationResponse,
    OrganizationSignup,
    TokenResponse,
)
from app.services.media_service import (
    ValidatedImage,
    new_storage_name,
    save_image,
    validate_image,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post(
    "/signup",
    response_model=OrganizationResponse,
    status_code=status.HTTP_201_CREATED,
)
def signup_organization(
    payload: OrganizationSignup,
    db: Session = Depends(get_db),
) -> Organization:
    """Register a new organization with a securely hashed password."""
    return _create_organization(db, payload)


@router.post(
    "/signup-with-logo",
    response_model=OrganizationResponse,
    status_code=status.HTTP_201_CREATED,
)
def signup_organization_with_logo(
    name: str = Form(..., min_length=1, max_length=150),
    email: str = Form(..., max_length=255),
    phone: str = Form(..., min_length=1, max_length=30),
    password: str = Form(..., min_length=8, max_length=128),
    logo_url: str | None = Form(default=None, max_length=500),
    description: str | None = Form(default=None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> Organization:
    """Register an organization and privately store its validated logo."""
    try:
        payload = OrganizationSignup(
            name=name,
            email=email,
            phone=phone,
            password=password,
            logo_url=logo_url,
            description=description,
        )
    except ValidationError as exc:
        errors = [
            {**error, "loc": ("body", *error["loc"])} for error in exc.errors()
        ]
        raise RequestValidationError(errors) from exc
    image = validate_image(file.file.read(settings.MEDIA_MAX_UPLOAD_BYTES + 1))
    return _create_organization(db, payload, image=image)


def _create_organization(
    db: Session,
    payload: OrganizationSignup,
    *,
    image: ValidatedImage | None = None,
) -> Organization:
    existing_org = db.scalar(
        select(Organization).where(Organization.email == payload.email)
    )
    if existing_org is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An organization with this email already exists.",
        )

    organization = Organization(
        name=payload.name,
        email=payload.email,
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        logo_url=payload.logo_url,
        description=payload.description,
    )
    db.add(organization)
    saved_path = None
    try:
        if image is not None:
            db.flush()
            asset_id = str(uuid.uuid4())
            storage_name = new_storage_name(image)
            saved_path = save_image(storage_name, image)
            organization.logo_url = f"/api/media/{asset_id}"
            db.add(
                MediaAsset(
                    id=asset_id,
                    organization_id=organization.id,
                    purpose="organization_logo",
                    storage_name=storage_name,
                    content_type=image.content_type,
                    file_size=len(image.content),
                )
            )
        db.commit()
    except IntegrityError:
        db.rollback()
        if saved_path is not None:
            saved_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An organization with this email already exists.",
        )
    except Exception:
        db.rollback()
        if saved_path is not None:
            saved_path.unlink(missing_ok=True)
        raise

    db.refresh(organization)
    return organization


@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
)
def login_organization(
    payload: OrganizationLogin,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Authenticate an organization and return a signed JWT access token."""
    organization = db.scalar(
        select(Organization).where(Organization.email == payload.email)
    )
    if organization is None or not verify_password(
        payload.password, organization.password_hash
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token = create_access_token(subject=str(organization.id))
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.get(
    "/me",
    response_model=OrganizationResponse,
    status_code=status.HTTP_200_OK,
)
def get_current_organization_profile(
    current_organization: Organization = Depends(get_current_organization),
) -> Organization:
    """Return the authenticated organization's profile."""
    return current_organization
