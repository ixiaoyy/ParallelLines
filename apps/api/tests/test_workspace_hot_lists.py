import asyncio
import unittest
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from app.core.exceptions import AppError
from app.schemas.workspace import HotListItem, HotListSnapshot
from app.services import workspace_hot_lists as hot


class HotListSingleFlightTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.settings = SimpleNamespace(redis_url=None)
        self.addCleanup(patch.stopall)
        patch.object(hot, "_MEMORY_CACHE", {}).start()
        patch.object(hot, "_SOURCE_LOADS", {}).start()

    async def test_timeout_is_shared_and_later_calls_can_retry(self):
        started = asyncio.Event()
        release = asyncio.Event()

        async def timeout(*_args):
            started.set()
            await release.wait()
            raise TimeoutError()

        with patch.object(hot, "_fetch_upstream", AsyncMock(side_effect=timeout)) as fetch:
            requests = asyncio.gather(
                *(hot.get_hot_list_snapshot(self.settings, "weibo") for _ in range(4)),
                return_exceptions=True,
            )
            await started.wait()
            release.set()
            results = await requests
            fetch.assert_awaited_once()
            for result in results:
                self.assertIsInstance(result, AppError)
                self.assertEqual(result.status_code, 503)

        items = [HotListItem(rank=1, title="New", url="https://example.org")]
        with patch.object(hot, "_fetch_upstream", AsyncMock(return_value=items)):
            snapshot = await hot.get_hot_list_snapshot(self.settings, "weibo")
        self.assertEqual(snapshot.items, items)

    async def test_manual_refresh_can_follow_a_shared_redis_hit(self):
        started = asyncio.Event()
        release = asyncio.Event()
        previous = HotListSnapshot(
            source="weibo",
            label="Previous",
            site_url="https://example.org",
            updated_at=datetime.now(UTC),
            stale=False,
            items=[],
        )

        async def read_redis(*_args):
            started.set()
            await release.wait()
            return hot.time.time(), previous

        items = [HotListItem(rank=1, title="New", url="https://example.org")]
        with (
            patch.object(hot, "_read_redis_snapshot", read_redis),
            patch.object(hot, "_fetch_upstream", AsyncMock(return_value=items)) as fetch,
        ):
            normal = asyncio.create_task(hot.get_hot_list_snapshot(self.settings, "weibo"))
            await started.wait()
            manual = asyncio.create_task(
                hot.get_hot_list_snapshot(self.settings, "weibo", force_refresh=True)
            )
            await asyncio.sleep(0)
            release.set()
            self.assertIs(await normal, previous)
            self.assertEqual((await manual).items, items)
            fetch.assert_awaited_once()

    async def test_cancelled_caller_leaves_refresh_running_for_others(self):
        started = asyncio.Event()
        release = asyncio.Event()
        items = [HotListItem(rank=1, title="New", url="https://example.org")]

        async def get_items(*_args):
            started.set()
            await release.wait()
            return items

        with patch.object(hot, "_fetch_upstream", AsyncMock(side_effect=get_items)) as fetch:
            leader = asyncio.create_task(hot.get_hot_list_snapshot(self.settings, "weibo"))
            await started.wait()
            other = asyncio.create_task(hot.get_hot_list_snapshot(self.settings, "weibo"))
            try:
                leader.cancel()
                with self.assertRaises(asyncio.CancelledError):
                    await leader
            finally:
                release.set()
            self.assertEqual((await other).items, items)
            fetch.assert_awaited_once()
