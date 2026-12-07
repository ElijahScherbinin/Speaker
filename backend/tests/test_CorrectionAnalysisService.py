import json
from typing import Any

import httpx
import pytest
import respx

from app.config.ApplicationConfig import ApplicationConfig
from app.dto.CorrectionAnalysisRequestDto import CorrectionAnalysisRequestDto
from app.mapper.CorrectionMapper import CorrectionMapper
from app.model.CorrectionCategory import CorrectionCategory
from app.model.TutorLevel import TutorLevel
from app.repository.ChatCompletionRepository import ChatCompletionRepository
from app.service.CorrectionAnalysisService import CorrectionAnalysisService

TEST_CHAT_COMPLETIONS_URL = "http://llm-server.test/v1/chat/completions"
TEST_HTTP_STATUS_OK: int = 200
EXPECTED_RETRY_CALL_COUNT: int = 2
EXPECTED_SINGLE_CALL_COUNT: int = 1


def build_correction_analysis_service() -> CorrectionAnalysisService:
    http_client = httpx.AsyncClient()
    chat_completion_repository = ChatCompletionRepository(
        base_url="http://llm-server.test/v1", http_client=http_client
    )
    return CorrectionAnalysisService(
        chat_completion_repository=chat_completion_repository,
        application_config=ApplicationConfig(
            llm_base_url="http://llm-server.test/v1",
            llm_model="test-model",
            request_timeout_seconds=30.0,
        ),
        correction_mapper=CorrectionMapper(),
    )


def build_analysis_request_dto() -> CorrectionAnalysisRequestDto:
    return CorrectionAnalysisRequestDto(
        user_text="I go to school yesterday", tutor_level=TutorLevel.BEGINNER
    )


def build_chat_completion_payload(content_text: str) -> dict[str, Any]:
    return {"choices": [{"message": {"content": content_text}}]}


def respond_with_llm_reply(llm_reply_text: str) -> None:
    respx.post(TEST_CHAT_COMPLETIONS_URL).respond(
        json=build_chat_completion_payload(llm_reply_text)
    )


class TestCorrectionAnalysisServiceAnalyzeStudentUtterance:
    @respx.mock
    @pytest.mark.asyncio()
    async def test_returns_corrections_from_valid_json_array(self) -> None:
        valid_json = json.dumps(
            [
                {
                    "original_fragment": "I go",
                    "corrected_text": "I went",
                    "explanation_text": "Past tense is required with yesterday.",
                    "category": "grammar",
                }
            ]
        )
        respond_with_llm_reply(valid_json)
        correction_analysis_service = build_correction_analysis_service()
        report_dto = await correction_analysis_service.analyze_student_utterance(
            build_analysis_request_dto()
        )
        assert len(report_dto.corrections) == 1
        assert report_dto.corrections[0].original_fragment == "I go"
        assert report_dto.corrections[0].corrected_text == "I went"
        assert report_dto.corrections[0].correction_category == CorrectionCategory.GRAMMAR

    @respx.mock
    @pytest.mark.asyncio()
    async def test_extracts_json_array_from_markdown_fences_and_prose(self) -> None:
        wrapped_reply = (
            "Here is the analysis:\n```json\n"
            + json.dumps(
                [
                    {
                        "original_fragment": "informations",
                        "corrected_text": "information",
                        "explanation_text": "Uncountable noun.",
                        "category": "vocabulary",
                    }
                ]
            )
            + "\n```"
        )
        respond_with_llm_reply(wrapped_reply)
        correction_analysis_service = build_correction_analysis_service()
        report_dto = await correction_analysis_service.analyze_student_utterance(
            build_analysis_request_dto()
        )
        assert len(report_dto.corrections) == 1
        assert report_dto.corrections[0].corrected_text == "information"

    @respx.mock
    @pytest.mark.asyncio()
    async def test_retries_once_when_json_is_broken_then_succeeds(self) -> None:
        chat_completion_route = respx.post(TEST_CHAT_COMPLETIONS_URL)
        chat_completion_route.side_effect = [
            httpx.Response(
                TEST_HTTP_STATUS_OK,
                json=build_chat_completion_payload("not a json at all"),
            ),
            httpx.Response(
                TEST_HTTP_STATUS_OK,
                json=build_chat_completion_payload(
                    json.dumps(
                        [
                            {
                                "original_fragment": "I go",
                                "corrected_text": "I went",
                                "explanation_text": "Past tense.",
                                "category": "grammar",
                            }
                        ]
                    )
                ),
            ),
        ]
        correction_analysis_service = build_correction_analysis_service()
        report_dto = await correction_analysis_service.analyze_student_utterance(
            build_analysis_request_dto()
        )
        assert len(chat_completion_route.calls) == EXPECTED_RETRY_CALL_COUNT
        assert len(report_dto.corrections) == 1

    @respx.mock
    @pytest.mark.asyncio()
    async def test_returns_empty_report_when_both_attempts_are_broken(self) -> None:
        chat_completion_route = respx.post(TEST_CHAT_COMPLETIONS_URL)
        chat_completion_route.side_effect = [
            httpx.Response(TEST_HTTP_STATUS_OK, json=build_chat_completion_payload("garbage")),
            httpx.Response(TEST_HTTP_STATUS_OK, json=build_chat_completion_payload("{broken")),
        ]
        correction_analysis_service = build_correction_analysis_service()
        report_dto = await correction_analysis_service.analyze_student_utterance(
            build_analysis_request_dto()
        )
        assert len(chat_completion_route.calls) == EXPECTED_RETRY_CALL_COUNT
        assert report_dto.corrections == []

    @respx.mock
    @pytest.mark.asyncio()
    async def test_empty_array_is_accepted_without_retry(self) -> None:
        chat_completion_route = respx.post(TEST_CHAT_COMPLETIONS_URL).respond(
            json=build_chat_completion_payload("[]")
        )
        correction_analysis_service = build_correction_analysis_service()
        report_dto = await correction_analysis_service.analyze_student_utterance(
            build_analysis_request_dto()
        )
        assert len(chat_completion_route.calls) == EXPECTED_SINGLE_CALL_COUNT
        assert report_dto.corrections == []

    @respx.mock
    @pytest.mark.asyncio()
    async def test_skips_malformed_entries_and_defaults_category(self) -> None:
        mixed_reply = json.dumps(
            [
                "just a string",
                {
                    "original_fragment": "",
                    "corrected_text": "x",
                    "explanation_text": "y",
                    "category": "grammar",
                },
                {
                    "original_fragment": "advices",
                    "corrected_text": "advice",
                    "explanation_text": "Uncountable.",
                    "category": "unknown_category",
                },
            ]
        )
        respond_with_llm_reply(mixed_reply)
        correction_analysis_service = build_correction_analysis_service()
        report_dto = await correction_analysis_service.analyze_student_utterance(
            build_analysis_request_dto()
        )
        assert len(report_dto.corrections) == 1
        assert report_dto.corrections[0].correction_category == CorrectionCategory.GRAMMAR

    @respx.mock
    @pytest.mark.asyncio()
    async def test_uses_level_in_analysis_prompt_and_non_streaming_request(self) -> None:
        chat_completion_route = respx.post(TEST_CHAT_COMPLETIONS_URL).respond(
            json=build_chat_completion_payload("[]")
        )
        correction_analysis_service = build_correction_analysis_service()
        await correction_analysis_service.analyze_student_utterance(build_analysis_request_dto())
        request_json = json.loads(chat_completion_route.calls.last.request.read().decode())
        assert request_json["stream"] is False
        assert request_json["model"] == "test-model"
        assert "beginner" in request_json["messages"][0]["content"]
        assert request_json["messages"][0]["role"] == "system"
        assert request_json["messages"][-1]["role"] == "user"
        assert request_json["messages"][-1]["content"] == "I go to school yesterday"
