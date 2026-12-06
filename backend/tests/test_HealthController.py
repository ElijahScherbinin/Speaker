from typing import TYPE_CHECKING, cast

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.controller.HealthController import HealthController
from app.dto.HealthReportDto import HealthReportDto

if TYPE_CHECKING:
    from app.service.HealthService import HealthService

TEST_HTTP_STATUS_OK = 200


class StubHealthService:
    async def collect_health_report(self) -> HealthReportDto:
        return HealthReportDto(is_ready=True, services=[])


def test_health_report_is_available_on_api_and_legacy_paths() -> None:
    health_controller = HealthController(cast("HealthService", StubHealthService()))
    application = FastAPI()
    application.include_router(health_controller.router)
    application.include_router(health_controller.legacy_router)
    test_client = TestClient(application)

    for health_path in ("/api/health", "/health"):
        health_response = test_client.get(health_path)

        assert health_response.status_code == TEST_HTTP_STATUS_OK
        assert health_response.json()["is_ready"] is True
