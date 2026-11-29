import unittest

from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session

from app.api.v1 import topics
from app.api.v1.dependencies import get_optional_current_user
from app.db.base import Base
from app.db.session import get_session
from app.models.forum import (
    Board,
    BoardMember,
    Poll,
    PollOption,
    PollVote,
    Post,
    Tag,
    Topic,
    topic_tags,
)
from app.models.interaction import Bookmark, Reaction, Vote
from app.models.social import UserRelationship
from app.models.user import User


class TopicFeedReadOnlyTests(unittest.IsolatedAsyncioTestCase):
    async def test_poll_details_and_tag_filter_keep_user_cache_isolation(self):
        topics.invalidate_topic_list_response_cache()
        self.addCleanup(topics.invalidate_topic_list_response_cache)
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(
            engine,
            tables=[
                model.__table__
                for model in (
                    Board,
                    BoardMember,
                    Topic,
                    Post,
                    Tag,
                    Poll,
                    PollOption,
                    PollVote,
                    User,
                    UserRelationship,
                    Bookmark,
                    Reaction,
                    Vote,
                )
            ]
            + [topic_tags],
        )
        user = User(
            id="1", username="fixture-member", email="member@example.org", hashed_password="x"
        )
        public = Board(id="1", slug="public", name="Public", description="")
        private = Board(
            id="2", slug="private", name="Private", description="", visibility="private"
        )
        topic = Topic(
            id="1",
            title="Public topic",
            slug="public-topic",
            board_id="1",
            user_id="1",
            tags=[
                Tag(id="1", name="First", slug="fixture"),
                Tag(id="2", name="fixture", slug="second"),
            ],
        )
        with Session(engine, expire_on_commit=False) as session:
            session.add_all(
                [
                    user,
                    public,
                    private,
                    topic,
                    BoardMember(id="1", board_id="2", user_id="1"),
                    Topic(
                        id="2",
                        title="Private topic",
                        slug="private-topic",
                        board_id="2",
                        user_id="1",
                    ),
                    Poll(id="1", topic_id="1", question="Example poll", total_votes=1),
                    PollOption(id="1", poll_id="1", label="Yes", position=1, vote_count=1),
                    PollVote(id="1", poll_id="1", option_id="1", user_id="1"),
                ]
            )
            session.commit()

        statements = []

        @event.listens_for(engine, "before_cursor_execute")
        def collect(_connection, _cursor, statement, *_args):
            statements.append(statement)

        class ReadSession:
            def __init__(self, session):
                self.session = session

            async def scalars(self, statement):
                return self.session.scalars(statement)

            async def execute(self, statement):
                return self.session.execute(statement)

        async def session_override():
            with Session(engine) as session:
                yield ReadSession(session)

        app = FastAPI()
        app.include_router(topics.router)
        app.dependency_overrides[get_session] = session_override
        app.dependency_overrides[get_optional_current_user] = lambda: None
        async with AsyncClient(transport=ASGITransport(app), base_url="http://fixture") as client:
            filtered = await client.get("/topics", params={"tag": "fixture"})
            self.assertEqual(filtered.status_code, 200)
            self.assertEqual([item["id"] for item in filtered.json()["data"]], ["1"])
            poll = filtered.json()["data"][0]["poll"]
            self.assertEqual([option["label"] for option in poll["options"]], ["Yes"])
            self.assertEqual(poll["selected_option_ids"], [])
            self.assertFalse(any("FROM poll_votes" in sql for sql in statements))

            anonymous = await client.get("/topics")
            self.assertEqual([item["id"] for item in anonymous.json()["data"]], ["1"])
            app.dependency_overrides[get_optional_current_user] = lambda: user
            member = await client.get("/topics")
            self.assertTrue(member.headers["Cache-Control"].startswith("private,"))
            rows = {item["id"]: item for item in member.json()["data"]}
            self.assertEqual(set(rows), {"1", "2"})
            self.assertEqual(rows["1"]["poll"]["selected_option_ids"], ["1"])

            app.dependency_overrides[get_optional_current_user] = lambda: None
            statements.clear()
            cached = await client.get("/topics")
            self.assertEqual(cached.content, anonymous.content)
            self.assertEqual(cached.headers["X-ParallelLines-Cache"], "hit")
            self.assertEqual(statements, [])
