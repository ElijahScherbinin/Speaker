from httpx import AsyncClient

from app.model.Message import Message
from app.model.ServiceName import ServiceName
from app.repository.ExternalServiceRepository import ExternalServiceRepository


class ChatCompletionRepository(ExternalServiceRepository):
    def __init__(self, base_url: str, http_client: AsyncClient) -> None:
        super().__init__(ServiceName.LM_STUDIO, base_url, http_client)

    async def complete_chat(
        self,
        system_prompt: str,
        dialogue_messages: list[Message],
        llm_model: str,
        llm_temperature: float,
    ) -> str:
        wire_messages = [{"role": "system", "content": system_prompt}]
        for message in dialogue_messages:
            wire_messages.append({"role": self._to_wire_role(message), "content": message.text})
        response = await self._http_client.post(
            f"{self._base_url}/chat/completions",
            json={
                "model": llm_model,
                "messages": wire_messages,
                "temperature": llm_temperature,
                "stream": False,
            },
        )
        response.raise_for_status()
        response_payload = response.json()
        choices = response_payload.get("choices", [])
        if not choices:
            raise ValueError("LM Studio returned no choices")
        message_content = choices[0].get("message", {}).get("content")
        if not isinstance(message_content, str):
            raise ValueError("LM Studio returned an empty message content")
        return message_content

    def _build_health_url(self) -> str:
        return f"{self._base_url}/models"

    def _to_wire_role(self, message: Message) -> str:
        return "assistant" if message.role.value == "tutor" else message.role.value
