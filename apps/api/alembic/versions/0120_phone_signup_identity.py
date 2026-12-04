"""Allow accounts registered with a verified phone instead of email."""

import sqlalchemy as sa

from alembic import op

revision = "0120_phone_signup_identity"
down_revision = "0119_romance_links"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.alter_column("email", existing_type=sa.String(255), nullable=True)
        batch.add_column(sa.Column("phone_digest", sa.String(64), nullable=True))
        batch.create_unique_constraint("uq_users_phone_digest", ["phone_digest"])


def downgrade() -> None:
    if (
        op.get_bind()
        .execute(
            sa.text("SELECT 1 FROM users WHERE email IS NULL OR phone_digest IS NOT NULL LIMIT 1")
        )
        .first()
    ):
        raise RuntimeError("Disable signup without rolling back existing phone identities")
    with op.batch_alter_table("users") as batch:
        batch.drop_constraint("uq_users_phone_digest", type_="unique")
        batch.drop_column("phone_digest")
        batch.alter_column("email", existing_type=sa.String(255), nullable=False)
