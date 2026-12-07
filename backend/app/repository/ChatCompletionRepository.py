from collections.abc import AsyncIterator

from httpx import AsyncClient

from app.dto.ChatCompletionChunkDto import ChatCompletionChunkDto
from app.model.Message import Message
from app.model.ServiceName import ServiceName
from app.repository.ExternalServiceRepository import ExternalServiceRepository


class ChatCompletionRepository(ExternalServiceRepository):
    def __init__(self, base_url: str, http_client: AsyncClient) -> None:
        super().__init__(ServiceName.LLM_SERVER, base_url, http_client)

    async def complete_chat(
        self,
        system_prompt: str,
        dialogue_messages: list[Message],
        llm_model: str,
        llm_temperature: float,
    ) -> str:
        response = await self._http_client.post(
            f"{self._base_url}/chat/completions",
            json=self._build_completion_payload(
                system_prompt=system_prompt,
                dialogue_messages=dialogue_messages,
                llm_model=llm_model,
                llm_temperature=llm_temperature,
                is_streaming=False,
            ),
        )
        response.raise_for_status()
        choices = response.json().get("choices", [])
        if not choices:
            raise ValueError("LLM server returned no choices")
        message_content = choices[0].get("message", {}).get("content")
        if not isinstance(message_content, str):
            raise ValueError("LLM server returned an empty message content")
        return message_content

    async def stream_chat_completion(
        self,
        system_prompt: str,
        dialogue_messages: list[Message],
        llm_model: str,
        llm_temperature: float,
    ) -> AsyncIterator[str]:
        async with self._http_client.stream(
            "POST",
            f"{self._base_url}/chat/completions",
            json=self._build_completion_payload(
                system_prompt=system_prompt,
                dialogue_messages=dialogue_messages,
                llm_model=llm_model,
                llm_temperature=llm_temperature,
                is_streaming=True,
            ),
        ) as streamed_response:
            streamed_response.raise_for_status()
            async for sse_line in streamed_response.aiter_lines():
                payload_text = self._extract_sse_payload_text(sse_line)
                if payload_text is None:
                    continue
                if payload_text == "[DONE]":
                    break
                chunk_dto = ChatCompletionChunkDto.model_validate_json(payload_text)
                for choice_dto in chunk_dto.choices:
                    if choice_dto.delta.content:
                        yield choice_dto.delta.content

    def _build_completion_payload(
        self,
        system_prompt: str,
        dialogue_messages: list[Message],
        llm_model: str,
        llm_temperature: float,
        is_streaming: bool,
    ) -> dict[str, object]:
        wire_messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
        for message in dialogue_messages:
            wire_messages.append({"role": self._to_wire_role(message), "content": message.text})
        return {
            "model": llm_model,
            "messages": wire_messages,
            "temperature": llm_temperature,
            "stream": is_streaming,
        }

    def _extract_sse_payload_text(self, sse_line: str) -> str | None:
        stripped_line = sse_line.strip()
        if not stripped_line.startswith("data:"):
            return None
        payload_text = stripped_line[len("data:") :].strip()
        return payload_text or None

    def _build_health_url(self) -> str:
        return f"{self._base_url}/models"

    def _to_wire_role(self, message: Message) -> str:
        return "assistant" if message.role.value == "tutor" else message.role.value
