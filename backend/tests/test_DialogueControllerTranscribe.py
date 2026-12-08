import io

import httpx
import pytest
import respx
from fastapi import HTTPException, UploadFile
from starlette.datastructures import Headers

from app.config.ApplicationConfig import ApplicationConfig
from app.controller.DialogueController import DialogueController
from app.model.TranscriptionLanguage import TranscriptionLanguage
from app.repository.ChatCompletionRepository import ChatCompletionRepository
from app.repository.SpeechSynthesisRepository import SpeechSynthesisRepository
from app.repository.SpeechTranscriptionRepository import SpeechTranscriptionRepository
from app.service.DialogueTurnService import DialogueTurnService
from app.service.TranscriptionLanguageService import TranscriptionLanguageService
from app.service.TutorPromptService import TutorPromptService

TEST_TRANSCRIPTIONS_URL = "http://whisper.test/inference"
TEST_WAV_BYTES = b"RIFF" + b"\x00" * 4 + b"WAVE" + b"\x00" * 44
TEST_INVALID_RECORDING_STATUS = 400
TEST_UPSTREAM_UNAVAILABLE_STATUS = 502
TEST_UPSTREAM_TIMEOUT_STATUS = 504


def build_transcription_repository() -> SpeechTranscriptionRepository:
    return SpeechTranscriptionRepository(
        base_url="http://whisper.test", http_client=httpx.AsyncClient()
    )


def build_dialogue_controller() -> DialogueController:
    application_config = ApplicationConfig(
        stt_base_url="http://whisper.test",
        tts_base_url="http://tts.test/v1",
        request_timeout_seconds=30.0,
    )
    return DialogueController(
        dialogue_turn_service=DialogueTurnService(
            chat_completion_repository=ChatCompletionRepository(
                base_url="http://llm-server.test/v1", http_client=httpx.AsyncClient()
            ),
            application_config=application_config,
            tutor_prompt_service=TutorPromptService(),
        ),
        speech_transcription_repository=build_transcription_repository(),
        speech_synthesis_repository=SpeechSynthesisRepository(
            base_url="http://tts.test/v1", http_client=httpx.AsyncClient()
        ),
        application_config=application_config,
        transcription_language_service=TranscriptionLanguageService(),
    )


def build_upload_file(file_bytes: bytes, content_type: str) -> UploadFile:
    upload_headers = Headers({"content-type": content_type})
    return UploadFile(
        file=io.BytesIO(file_bytes),
        size=len(file_bytes),
        filename="user-speech.wav",
        headers=upload_headers,
    )


class TestTranscribeRecordedAudioValidation:
    @pytest.mark.asyncio()
    async def test_empty_audio_returns_400(self) -> None:
        dialogue_controller = build_dialogue_controller()
        upload_file = build_upload_file(b"", "audio/wav")
        with pytest.raises(HTTPException) as http_error_info:
            await dialogue_controller.transcribe_recorded_audio(upload_file)
        assert http_error_info.value.status_code == TEST_INVALID_RECORDING_STATUS

    @pytest.mark.asyncio()
    async def test_non_wav_content_type_returns_400(self) -> None:
        dialogue_controller = build_dialogue_controller()
        upload_file = build_upload_file(TEST_WAV_BYTES, "audio/webm")
        with pytest.raises(HTTPException) as http_error_info:
            await dialogue_controller.transcribe_recorded_audio(upload_file)
        assert http_error_info.value.status_code == TEST_INVALID_RECORDING_STATUS

    @pytest.mark.asyncio()
    async def test_missing_wav_signature_returns_400(self) -> None:
        dialogue_controller = build_dialogue_controller()
        upload_file = build_upload_file(b"\x00" * 100, "audio/wav")
        with pytest.raises(HTTPException) as http_error_info:
            await dialogue_controller.transcribe_recorded_audio(upload_file)
        assert http_error_info.value.status_code == TEST_INVALID_RECORDING_STATUS

    @pytest.mark.asyncio()
    @respx.mock
    async def test_valid_wav_returns_transcribed_text(self) -> None:
        respx.post(TEST_TRANSCRIPTIONS_URL).mock(
            return_value=httpx.Response(
                200,
                json={
                    "text": "Hello tutor",
                    "language": "en",
                    "segments": [
                        {
                            "text": " Hello tutor",
                            "no_speech_prob": 0.01,
                            "avg_logprob": -0.2,
                        }
                    ],
                },
            )
        )
        dialogue_controller = build_dialogue_controller()
        upload_file = build_upload_file(TEST_WAV_BYTES, "audio/wav")
        response_dto = await dialogue_controller.transcribe_recorded_audio(upload_file)
        assert response_dto.transcribed_text == "Hello tutor"
        assert response_dto.detected_language == "en"

    @pytest.mark.asyncio()
    @respx.mock
    async def test_auto_mode_sends_bilingual_prompt(self) -> None:
        transcriptions_route = respx.post(TEST_TRANSCRIPTIONS_URL).mock(
            return_value=httpx.Response(
                200,
                json={
                    "text": "Hello",
                    "language": "en",
                    "segments": [{"text": " Hello", "no_speech_prob": 0.01, "avg_logprob": -0.2}],
                },
            )
        )
        dialogue_controller = build_dialogue_controller()
        upload_file = build_upload_file(TEST_WAV_BYTES, "audio/wav")
        await dialogue_controller.transcribe_recorded_audio(
            upload_file, transcription_language=TranscriptionLanguage.AUTO
        )
        sent_request = transcriptions_route.calls.last.request
        sent_body_bytes = sent_request.read()
        assert b'name="prompt"' in sent_body_bytes
        assert b'name="model"' not in sent_body_bytes
        assert b'name="language"\r\n\r\nauto' in sent_body_bytes


class TestTranscribeUpstreamFailures:
    @pytest.mark.asyncio()
    @respx.mock
    async def test_upstream_400_passes_detail_through(self) -> None:
        respx.post(TEST_TRANSCRIPTIONS_URL).mock(return_value=httpx.Response(400, text="bad audio"))
        dialogue_controller = build_dialogue_controller()
        upload_file = build_upload_file(TEST_WAV_BYTES, "audio/wav")
        with pytest.raises(HTTPException) as http_error_info:
            await dialogue_controller.transcribe_recorded_audio(upload_file)
        assert http_error_info.value.status_code == TEST_INVALID_RECORDING_STATUS
        assert http_error_info.value.detail == "bad audio"

    @pytest.mark.asyncio()
    @respx.mock
    async def test_upstream_unavailable_maps_to_502(self) -> None:
        respx.post(TEST_TRANSCRIPTIONS_URL).mock(
            return_value=httpx.Response(503, text="overloaded")
        )
        dialogue_controller = build_dialogue_controller()
        upload_file = build_upload_file(TEST_WAV_BYTES, "audio/wav")
        with pytest.raises(HTTPException) as http_error_info:
            await dialogue_controller.transcribe_recorded_audio(upload_file)
        assert http_error_info.value.status_code == TEST_UPSTREAM_UNAVAILABLE_STATUS

    @pytest.mark.asyncio()
    @respx.mock
    async def test_upstream_timeout_maps_to_504(self) -> None:
        respx.post(TEST_TRANSCRIPTIONS_URL).mock(side_effect=httpx.TimeoutException("slow"))
        dialogue_controller = build_dialogue_controller()
        upload_file = build_upload_file(TEST_WAV_BYTES, "audio/wav")
        with pytest.raises(HTTPException) as http_error_info:
            await dialogue_controller.transcribe_recorded_audio(upload_file)
        assert http_error_info.value.status_code == TEST_UPSTREAM_TIMEOUT_STATUS
