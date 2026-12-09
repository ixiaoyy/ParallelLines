"""Internal, read-only source of eligible main-site subjects for account reconciliation."""

from __future__ import annotations

import argparse
import asyncio
import json
import re

from sqlalchemy import or_, select

from app.db.session import AsyncSessionLocal
from app.models.user import User

BATCH_SIZE = 250
SUBJECT = re.compile(r"[1-9][0-9]{0,18}")


def eligible_subjects():
    # The primary login itself treats active as eligible. Do not provision
    # pending/unverified, blocked, deleted, or system-operated persona accounts.
    return select(User.id).where(
        User.status == "active",
        User.is_persona.is_(False),
        or_(User.email.is_not(None), User.phone_digest.is_not(None)),
    )


async def print_subjects(
    exact: str | None, *, profile: bool = False, include_name: bool = False
) -> None:
    async with AsyncSessionLocal() as session:
        query = eligible_subjects()
        if exact is not None:
            exact_query = query.where(User.id == exact)
            if profile:
                # New API's existing trusted account sync already receives these
                # fields. This exact-mode output is private stdin input, not a log.
                row = (
                    await session.execute(
                        exact_query.add_columns(User.username, User.email, User.display_name)
                    )
                ).one_or_none()
                print(
                    json.dumps(
                        {"eligible": False}
                        if row is None
                        else {
                            "eligible": True,
                            "subject": row[0],
                            "username": row[1],
                            "email": row[2],
                            **({"display_name": row[3] or row[1]} if include_name else {}),
                        }
                    )
                )
            else:
                active = await session.scalar(exact_query)
                print(json.dumps({"eligible": active == exact}))
            return

        cursor = "0"
        while True:
            page = (
                await session.scalars(
                    query.where(User.id > cursor).order_by(User.id).limit(BATCH_SIZE)
                )
            ).all()
            if not page:
                break
            for value in page:
                print(json.dumps({"subject": value}))
            cursor = page[-1]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--subject", help="Recheck the eligibility of one exact canonical main subject"
    )
    parser.add_argument(
        "--profile",
        action="store_true",
        help="Private same-party New API sync fields for one subject",
    )
    parser.add_argument(
        "--include-name", action="store_true", help="Add Main display name for the signup wallet"
    )
    args = parser.parse_args()
    if args.include_name and not args.profile:
        parser.error("include-name requires a private profile")
    if args.profile and not args.subject:
        parser.error("profile requests require one exact subject")
    if args.subject is not None and not SUBJECT.fullmatch(args.subject):
        parser.error("invalid subject")
    asyncio.run(print_subjects(args.subject, profile=args.profile, include_name=args.include_name))


if __name__ == "__main__":
    main()
