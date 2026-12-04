import httpx

from app.config.ApplicationConfig import ApplicationConfig


class BaseHttpClient:
    def __init__(self, application_config: ApplicationConfig) -> None:
        self._http_client = httpx.AsyncClient(timeout=application_config.request_timeout_seconds)

    def acquire_client(self) -> httpx.AsyncClient:
        return self._http_client

    async def release_client(self) -> None:
        await self._http_client.aclose()
