from abc import ABC, abstractmethod

import httpx

from app.model.ExternalServiceHealth import ExternalServiceHealth
from app.model.ServiceHealthState import ServiceHealthState
from app.model.ServiceName import ServiceName


class ExternalServiceRepository(ABC):
    def __init__(
        self, service_name: ServiceName, base_url: str, http_client: httpx.AsyncClient
    ) -> None:
        self._service_name = service_name
        self._base_url = base_url
        self._http_client = http_client

    async def fetch_service_health(self) -> ExternalServiceHealth:
        try:
            response = await self._http_client.get(self._build_health_url())
            response.raise_for_status()
            return ExternalServiceHealth(
                service_name=self._service_name,
                state=ServiceHealthState.UP,
                detail=response.text[:200],
            )
        except httpx.HTTPError as http_error:
            return ExternalServiceHealth(
                service_name=self._service_name,
                state=ServiceHealthState.DOWN,
                detail=str(http_error)[:200],
            )

    @abstractmethod
    def _build_health_url(self) -> str: ...
