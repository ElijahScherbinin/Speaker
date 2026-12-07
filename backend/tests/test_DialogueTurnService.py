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
from app.service.TutorPromptService import TutorPromptService

TEST_LLM_TEMPERATURE: float = 0.7
TEST_CHAT_COMPLETIONS_URL = "http://llm-server.test/v1/chat/completions"


def build_dialogue_turn_service() -> DialogueTurnService:
    http_client = httpx.AsyncClient()
    chat_completion_repository = ChatCompletionRepository(
        base_url="http://llm-server.test/v1", http_client=http_client
    )
    return DialogueTurnService(
        chat_completion_repository=chat_completion_repository,
        application_config=ApplicationConfig(
            llm_base_url="http://llm-server.test/v1",
            llm_model="test-model",
            llm_temperature=TEST_LLM_TEMPERATURE,
            request_timeout_seconds=30.0,
        ),
        tutor_prompt_service=TutorPromptService(),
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


def build_streaming_response_body(token_texts: list[str]) -> str:
    sse_lines = [
        "data: " + json.dumps({"choices": [{"delta": {"content": token_text}}]})
        for token_text in token_texts
    ]
    sse_lines.append("data: [DONE]")
    return "\n\n".join(sse_lines) + "\n\n"


class TestDialogueTurnServiceProcessDialogueTurn:
    @respx.mock
    @pytest.mark.asyncio()
    async def test_returns_tutor_reply_from_streamed_tokens(self) -> None:
        respx.post(TEST_CHAT_COMPLETIONS_URL).respond(
            content=build_streaming_response_body(["Great ", "to hear ", "that!"]),
            headers={"content-type": "text/event-stream"},
        )
        dialogue_turn_service = build_dialogue_turn_service()
        response_dto = await dialogue_turn_service.process_dialogue_turn(
            build_dialogue_turn_request_dto()
        )
        assert response_dto.tutor_text == "Great to hear that!"

    @respx.mock
    @pytest.mark.asyncio()
    async def test_sends_system_and_history_and_user_messages_to_llm(self) -> None:
        chat_completion_route = respx.post(TEST_CHAT_COMPLETIONS_URL).respond(
            content=build_streaming_response_body(["Ok"]),
            headers={"content-type": "text/event-stream"},
        )
        dialogue_turn_service = build_dialogue_turn_service()
        await dialogue_turn_service.process_dialogue_turn(build_dialogue_turn_request_dto())
        request_json = chat_completion_route.calls.last.request.read().decode()
        wire_roles = [wire_message["role"] for wire_message in json_loads(request_json)["messages"]]
        assert wire_roles == ["system", "user", "assistant", "user"]

    @respx.mock
    @pytest.mark.asyncio()
    async def test_requests_streaming_from_llm(self) -> None:
        chat_completion_route = respx.post(TEST_CHAT_COMPLETIONS_URL).respond(
            content=build_streaming_response_body(["Ok"]),
            headers={"content-type": "text/event-stream"},
        )
        dialogue_turn_service = build_dialogue_turn_service()
        await dialogue_turn_service.process_dialogue_turn(build_dialogue_turn_request_dto())
        request_json = chat_completion_route.calls.last.request.read().decode()
        assert json_loads(request_json)["stream"] is True
        assert json_loads(request_json)["model"] == "test-model"
        assert json_loads(request_json)["temperature"] == TEST_LLM_TEMPERATURE

    @respx.mock
    @pytest.mark.asyncio()
    async def test_skips_empty_delta_chunks_and_stops_on_done_marker(self) -> None:
        sse_body = (
            "data: "
            + json.dumps({"choices": [{"delta": {"content": ""}}]})
            + "\n\n"
            + "data: "
            + json.dumps({"choices": [{"delta": {"content": "Hello"}}]})
            + "\n\n"
            + "data: "
            + json.dumps({"choices": [{"delta": {}}]})
            + "\n\n"
            + "data: [DONE]\n\n"
            + "data: "
            + json.dumps({"choices": [{"delta": {"content": "Ignored"}}]})
            + "\n\n"
        )
        respx.post(TEST_CHAT_COMPLETIONS_URL).respond(
            content=sse_body, headers={"content-type": "text/event-stream"}
        )
        dialogue_turn_service = build_dialogue_turn_service()
        response_dto = await dialogue_turn_service.process_dialogue_turn(
            build_dialogue_turn_request_dto()
        )
        assert response_dto.tutor_text == "Hello"


def json_loads(request_body: str) -> dict[str, Any]:
    decoded_json: dict[str, Any] = json.loads(request_body)
    return decoded_json
