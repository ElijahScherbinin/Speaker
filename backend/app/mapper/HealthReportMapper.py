from app.dto.HealthReportDto import HealthReportDto
from app.dto.ServiceHealthDto import ServiceHealthDto
from app.model.ExternalServiceHealth import ExternalServiceHealth
from app.model.ServiceHealthState import ServiceHealthState


class HealthReportMapper:
    def to_dto(self, external_service_healths: list[ExternalServiceHealth]) -> HealthReportDto:
        service_health_dtos = [
            ServiceHealthDto(
                service_name=external_service_health.service_name,
                state=external_service_health.state,
                detail=external_service_health.detail,
            )
            for external_service_health in external_service_healths
        ]
        all_services_up = all(
            service_health_dto.state == ServiceHealthState.UP
            for service_health_dto in service_health_dtos
        )
        return HealthReportDto(is_ready=all_services_up, services=service_health_dtos)
