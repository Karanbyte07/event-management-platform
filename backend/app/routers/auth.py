"""Organization authentication routes.

Access tokens issued here are stateless JWTs. Client logout is handled by
discarding the stored access token on the frontend; a token revocation list or
blacklist can be introduced later if immediate server-side invalidation is
required.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token, hash_password, verify_password
from app.db.session import get_db
from app.dependencies.auth import get_current_organization
from app.models.organization import Organization
from app.schemas.auth import (
    OrganizationLogin,
    OrganizationResponse,
    OrganizationSignup,
    TokenResponse,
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
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An organization with this email already exists.",
        )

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
