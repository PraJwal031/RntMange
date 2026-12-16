import os
import unittest
from datetime import datetime, timezone
from unittest.mock import patch
from zoneinfo import ZoneInfo

os.environ.setdefault(
    "DATABASE_URL",
    "postgresql://test:test@localhost/test?sslmode=require",
)
os.environ.setdefault("JWT_SECRET", "test-secret-value-that-is-at-least-32-chars")

from main import (  # noqa: E402
    _daily_reminder_trigger,
    _schedule_startup_catchup,
    _should_run_startup_catchup,
    app,
    reminder_scheduler,
)


class AppConfigTests(unittest.TestCase):
    def test_api_documentation_routes_are_disabled(self) -> None:
        route_paths = {
            getattr(route, "path", None)
            for route in app.routes
        }

        self.assertIsNone(app.docs_url)
        self.assertIsNone(app.redoc_url)
        self.assertIsNone(app.openapi_url)
        self.assertNotIn("/docs", route_paths)
        self.assertNotIn("/redoc", route_paths)
        self.assertNotIn("/openapi.json", route_paths)

    def test_health_endpoint_returns_ok(self) -> None:
        health_route = next(
            route for route in app.routes if getattr(route, "path", None) == "/health"
        )

        self.assertIn("GET", health_route.methods)
        self.assertEqual(health_route.endpoint(), {"status": "ok"})

    def test_scheduler_uses_0900_asia_kolkata(self) -> None:
        trigger = _daily_reminder_trigger()
        next_fire = trigger.get_next_fire_time(
            None,
            datetime(2026, 12, 17, 0, 0, tzinfo=timezone.utc),
        )

        self.assertEqual(reminder_scheduler.timezone.key, "Asia/Kolkata")
        self.assertEqual(trigger.timezone.key, "Asia/Kolkata")
        self.assertEqual(
            next_fire,
            datetime(2026, 12, 17, 9, 0, tzinfo=ZoneInfo("Asia/Kolkata")),
        )

    def test_startup_catchup_starts_at_0900_ist(self) -> None:
        before_nine_ist = datetime(2026, 12, 17, 3, 29, tzinfo=timezone.utc)
        at_nine_ist = datetime(2026, 12, 17, 3, 30, tzinfo=timezone.utc)

        self.assertFalse(_should_run_startup_catchup(before_nine_ist))
        self.assertTrue(_should_run_startup_catchup(at_nine_ist))
        with patch("main.reminder_scheduler.add_job") as add_job:
            _schedule_startup_catchup(before_nine_ist)
            add_job.assert_not_called()

            _schedule_startup_catchup(at_nine_ist)

        add_job.assert_called_once()
        self.assertEqual(add_job.call_args.kwargs["run_date"], at_nine_ist)
        self.assertEqual(
            add_job.call_args.kwargs["kwargs"],
            {"timezone_name": "Asia/Kolkata"},
        )
