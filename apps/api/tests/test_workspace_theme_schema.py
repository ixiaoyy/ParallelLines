import json
from unittest import TestCase

from app.core.exceptions import ValidationError
from app.schemas.workspace import parse_workspace_update


class WorkspaceThemeSchemaTest(TestCase):
    def _parse(self, config):
        payload = {"expected_revision": "1", "schema_version": 1, "config": config}
        return parse_workspace_update(bytearray(json.dumps(payload), "utf-8")).config

    def test_accepts_old_settings_and_round_trips_optional_theme_in_current_and_tab_settings(self):
        theme = {"mode": "light", "color": "#E5CB57", "preset": "pale-yellow"}
        old = {"global": {"background": "#121212"}}
        self.assertEqual(self._parse(old), old)
        current = {
            "global": {**old["global"], "deskTheme": theme},
            "tabList": [{
                "id": "tab-1",
                "data": {"global": {"deskTheme": {"mode": "dark", "color": "#123456"}}},
            }],
        }
        self.assertEqual(self._parse(current), current)

    def test_rejects_unknown_fields_modes_and_styles(self):
        for value in (
            {},
            {"mode": "auto", "color": "#123456"},
            {"mode": "light", "color": "url(https://example.invalid)"},
            {"mode": "light", "color": "#123456", "preset": "has space"},
            {"mode": "dark", "color": "#123456", "css": "color:red"},
        ):
            with self.subTest(value=value), self.assertRaises(ValidationError):
                self._parse({"global": {"deskTheme": value}})
