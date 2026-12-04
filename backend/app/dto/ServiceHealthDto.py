from pydantic import BaseModel

from app.model.ServiceHealthState import ServiceHealthState
from app.model.ServiceName import ServiceName


class ServiceHealthDto(BaseModel):
    service_name: ServiceName
    state: ServiceHealthState
    detail: str
