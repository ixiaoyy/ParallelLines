from fastapi.testclient import TestClient

from app.main import create_app


def test_healthz() -> None:
    client = TestClient(create_app())
    response = client.get("/healthz")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_retired_pdf_translation_routes_are_not_served() -> None:
    app = create_app()
    client = TestClient(app)
    path = "/api/v1/pdf-translations"
    assert client.post(path).status_code == 404
    assert client.get(f"{path}/capabilities").status_code == 404
    assert not any(route.startswith(path) for route in app.openapi()["paths"])
