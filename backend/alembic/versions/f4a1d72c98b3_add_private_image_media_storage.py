"""add private image media storage

Revision ID: f4a1d72c98b3
Revises: e2b3cdf010a6
Create Date: 2026-12-11 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f4a1d72c98b3"
down_revision: Union[str, Sequence[str], None] = "e2b3cdf010a6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "media_assets",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("organization_id", sa.Integer(), nullable=False),
        sa.Column("event_id", sa.Integer(), nullable=True),
        sa.Column("purpose", sa.String(length=30), nullable=False),
        sa.Column("storage_name", sa.String(length=80), nullable=False),
        sa.Column("content_type", sa.String(length=30), nullable=False),
        sa.Column("file_size", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "purpose IN ('organization_logo', 'event_banner', 'event_logo', 'landing_image')",
            name="ck_media_assets_valid_purpose",
        ),
        sa.CheckConstraint("file_size > 0", name="ck_media_assets_positive_file_size"),
        sa.ForeignKeyConstraint(["event_id"], ["events.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["organization_id"], ["organizations.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("storage_name"),
    )
    op.create_index(
        op.f("ix_media_assets_event_id"), "media_assets", ["event_id"], unique=False
    )
    op.create_index(
        op.f("ix_media_assets_organization_id"),
        "media_assets",
        ["organization_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_media_assets_organization_id"), table_name="media_assets")
    op.drop_index(op.f("ix_media_assets_event_id"), table_name="media_assets")
    op.drop_table("media_assets")
