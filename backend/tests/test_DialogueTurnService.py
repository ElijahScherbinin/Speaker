import json
from typing import Any

import httpx
import pytest
import respx

from app.config.ApplicationConfig import ApplicationConfig
from app.dto.DialogueTurnRequestDto import DialogueTurnRequestDto
from app.dto.MessageDto import MessageDto
from app.model.DialogueRole import DialogueRole
from app.repository.ChatCompletionRepository import ChatCompletionRepository
from app.service.DialogueTurnService import DialogueTurnService

TEST_LLM_TEMPERATURE: float = 0.7


def build_dialogue_turn_service() -> DialogueTurnService:
    http_client = httpx.AsyncClient()
    chat_completion_repository = ChatCompletionRepository(
        base_url="http://lmstudio.test/v1", http_client=http_client
    )
    return DialogueTurnService(
        chat_completion_repository=chat_completion_repository,
        application_config=ApplicationConfig(
            lmstudio_base_url="http://lmstudio.test/v1",
            llm_model="test-model",
            llm_temperature=0.7,
            request_timeout_seconds=30.0,
        ),
    )


def build_dialogue_turn_request_dto() -> DialogueTurnRequestDto:
    return DialogueTurnRequestDto(
        dialogue_history_messages=[
            MessageDto(role=DialogueRole.USER, text="Hello"),
            MessageDto(role=DialogueRole.TUTOR, text="Hi! How are you?"),
        ],
        user_text="I am fine",
        tutor_level="beginner",
        tutor_scenario="free_talk",
    )


class TestDialogueTurnServiceProcessDialogueTurn:
    @respx.mock
    @pytest.mark.asyncio()
    async def test_returns_tutor_reply_from_chat_completion(self) -> None:
        respx.post("http://lmstudio.test/v1/chat/completions").respond(
            json={"choices": [{"message": {"role": "assistant", "content": "Great to hear that!"}}]}
        )
        dialogue_turn_service = build_dialogue_turn_service()
        response_dto = await dialogue_turn_service.process_dialogue_turn(
            build_dialogue_turn_request_dto()
        )
        assert response_dto.tutor_text == "Great to hear that!"

    @respx.mock
    @pytest.mark.asyncio()
    async def test_sends_system_and_history_and_user_messages_to_llm(self) -> None:
        chat_completion_route = respx.post("http://lmstudio.test/v1/chat/completions").respond(
            json={"choices": [{"message": {"role": "assistant", "content": "Ok"}}]}
        )
        dialogue_turn_service = build_dialogue_turn_service()
        await dialogue_turn_service.process_dialogue_turn(build_dialogue_turn_request_dto())
        request_json = chat_completion_route.calls.last.request.read().decode()
        wire_roles = [wire_message["role"] for wire_message in json_loads(request_json)["messages"]]
        assert wire_roles == ["system", "user", "assistant", "user"]

    @respx.mock
    @pytest.mark.asyncio()
    async def test_sends_configured_model_and_temperature(self) -> None:
        chat_completion_route = respx.post("http://lmstudio.test/v1/chat/completions").respond(
            json={"choices": [{"message": {"role": "assistant", "content": "Ok"}}]}
        )
        dialogue_turn_service = build_dialogue_turn_service()
        await dialogue_turn_service.process_dialogue_turn(build_dialogue_turn_request_dto())
        request_json = chat_completion_route.calls.last.request.read().decode()
        assert json_loads(request_json)["model"] == "test-model"
        assert json_loads(request_json)["temperature"] == TEST_LLM_TEMPERATURE

    @respx.mock
    @pytest.mark.asyncio()
    async def test_raises_when_llm_returns_no_choices(self) -> None:
        respx.post("http://lmstudio.test/v1/chat/completions").respond(json={"choices": []})
        dialogue_turn_service = build_dialogue_turn_service()
        with pytest.raises(ValueError):
            await dialogue_turn_service.process_dialogue_turn(build_dialogue_turn_request_dto())


def json_loads(request_body: str) -> dict[str, Any]:
    decoded_json: dict[str, Any] = json.loads(request_body)
    return decoded_json
