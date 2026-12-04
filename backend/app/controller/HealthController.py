from fastapi import APIRouter

from app.dto.HealthReportDto import HealthReportDto
from app.service.HealthService import HealthService


class HealthController:
    def __init__(self, health_service: HealthService) -> None:
        self._health_service = health_service
        self.router = APIRouter(prefix="/api/health", tags=["health"])
        self.router.add_api_route(
            path="",
            endpoint=self.read_health_report,
            methods=["GET"],
            response_model=HealthReportDto,
            summary="Returns readiness of LM Studio and Speaches",
        )

    async def read_health_report(self) -> HealthReportDto:
        return await self._health_service.collect_health_report()
