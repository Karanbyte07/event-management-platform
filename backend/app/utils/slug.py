import re
import unicodedata

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.event import Event

_NON_ALNUM_RE = re.compile(r"[^a-z0-9]+")


def slugify(text: str, max_length: int = 200) -> str:
    """Convert text into a lowercase, URL-safe hyphenated slug."""
    normalized = (
        unicodedata.normalize("NFKD", text)
        .encode("ascii", "ignore")
        .decode("ascii")
        .lower()
    )
    slug = _NON_ALNUM_RE.sub("-", normalized).strip("-")
    if not slug:
        slug = "event"
    if len(slug) > max_length:
        slug = slug[:max_length].rstrip("-") or "event"
    return slug


def generate_unique_slug(
    db: Session,
    name: str,
    max_length: int = 220,
) -> str:
    """Generate a unique Event slug, resolving collisions with numeric suffixes."""
    base_max_len = max(1, max_length - 12)
    base_slug = slugify(name, max_length=base_max_len)

    existing_slugs = set(
        db.scalars(
            select(Event.slug).where(
                (Event.slug == base_slug) | (Event.slug.like(f"{base_slug}-%"))
            )
        ).all()
    )

    if base_slug not in existing_slugs:
        return base_slug

    suffix = 2
    while True:
        candidate = f"{base_slug}-{suffix}"
        if candidate not in existing_slugs:
            return candidate
        suffix += 1
