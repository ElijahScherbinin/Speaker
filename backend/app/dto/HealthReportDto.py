from pydantic import BaseModel

from app.dto.ServiceHealthDto import ServiceHealthDto


class HealthReportDto(BaseModel):
    is_ready: bool
    services: list[ServiceHealthDto]
