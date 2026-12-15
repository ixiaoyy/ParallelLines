import importlib.util
from ipaddress import IPv4Address, IPv4Network
from pathlib import Path
import unittest


HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location("workspace_ai", HERE / "render-workspace-ai.py")
WORKSPACE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(WORKSPACE)


class WorkspaceAINetworkTest(unittest.TestCase):
    def test_identity_direction_and_literal_routes(self):
        edge, main, new_api = map(IPv4Address, ("172.25.70.2", "172.25.70.3", "172.25.70.4"))
        rendered = WORKSPACE.render(IPv4Network("172.25.70.0/28"), edge, main, new_api)
        self.assertIn("listen 172.25.70.2:8443 ssl;", rendered)
        self.assertNotIn("listen 8443", rendered)
        paths = [
            ("/workspace-ai/v1/policy", "GET", main, new_api, 3000),
            ("/workspace-ai/internal/v1/chat/completions", "POST", main, new_api, 3000),
            ("/workspace-ai/internal/v1/images/edits", "POST", main, new_api, 3000),
            ("/workspace-ai/internal/v1/images/generations", "POST", main, new_api, 3000),
            ("/api/v1/workspace/ai/redeem", "POST", new_api, main, 8000),
        ]
        for path, method, caller, destination, port in paths:
            with self.subTest(path=path):
                body = rendered.split(f"location = {path} {{\n", 1)[1].split("\n    }", 1)[0]
                self.assertIn(f"allow {caller};\n        deny all;", body)
                self.assertIn(f"proxy_pass http://{destination}:{port};", body)
                self.assertIn(f"$request_method != {method}", body)
                self.assertIn(f'$request_uri != "{path}"', body)
        self.assertIn("client_max_body_size 448k;", rendered)
        self.assertIn("client_max_body_size 16k;", rendered)
        self.assertEqual(rendered.count("location = "), 5)
        self.assertIn("location / { return 404; }", rendered)
        self.assertIn("proxy_pass_request_headers off;", rendered)
        self.assertNotIn("X-Forwarded-For", rendered)
        self.assertIn("proxy_next_upstream off;", rendered)

    def test_rejects_bad_private_address_assignments(self):
        for network, addresses in [
            ("100.64.25.0/28", ("100.64.25.2", "100.64.25.3", "100.64.25.4")),
            ("172.25.70.0/30", ("172.25.70.1", "172.25.70.2", "172.25.70.3")),
            ("172.25.70.0/28", ("172.25.70.2", "172.25.70.2", "172.25.70.4")),
            ("172.25.70.0/28", ("172.25.70.2", "172.25.71.3", "172.25.70.4")),
            ("172.25.70.0/28", ("172.25.70.1", "172.25.70.3", "172.25.70.4")),
            ("172.25.70.0/28", ("172.25.70.2", "172.25.70.3", "172.25.70.15")),
        ]:
            with self.subTest(network=network, addresses=addresses), self.assertRaises(ValueError):
                WORKSPACE.render(IPv4Network(network), *map(IPv4Address, addresses))

    def test_public_blocks_are_limited_to_internal_namespaces(self):
        redeem = "^/api/v1/workspace/ai/redeem(?:/|$)"
        for file in ("default.conf", "forum.conf", "games.conf"):
            source = (HERE / file).read_text(encoding="utf-8")
            self.assertEqual(source.count(f"location ~ {redeem}"), 3 if file == "default.conf" else 2)
            self.assertNotIn("listen 8443", source)
        default = (HERE / "default.conf").read_text(encoding="utf-8")
        self.assertEqual(default.count("location ~ ^/workspace-ai(?:/|$)"), 2)
        self.assertIn("location /api/ {", default)


if __name__ == "__main__":
    unittest.main()
