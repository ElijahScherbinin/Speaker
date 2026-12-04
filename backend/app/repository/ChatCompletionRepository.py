from httpx import AsyncClient

from app.model.ServiceName import ServiceName
from app.repository.ExternalServiceRepository import ExternalServiceRepository


class ChatCompletionRepository(ExternalServiceRepository):
    def __init__(self, base_url: str, http_client: AsyncClient) -> None:
        super().__init__(ServiceName.LM_STUDIO, base_url, http_client)

    def _build_health_url(self) -> str:
        return f"{self._base_url}/models"
