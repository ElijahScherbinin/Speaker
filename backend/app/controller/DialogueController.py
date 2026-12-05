import json
from collections.abc import AsyncIterator

from fastapi import APIRouter, HTTPException, Response, UploadFile
from fastapi.responses import StreamingResponse

from app.config.ApplicationConfig import ApplicationConfig
from app.dto.DialogueTurnRequestDto import DialogueTurnRequestDto
from app.dto.DialogueTurnResponseDto import DialogueTurnResponseDto
from app.dto.SpeechSynthesisRequestDto import SpeechSynthesisRequestDto
from app.dto.TranscriptionResponseDto import TranscriptionResponseDto
from app.model.ExternalServiceError import ExternalServiceError, ExternalServiceFailureKind
from app.model.TranscriptionLanguage import TranscriptionLanguage
from app.repository.SpeechSynthesisRepository import SpeechSynthesisRepository
from app.repository.SpeechTranscriptionRepository import SpeechTranscriptionRepository
from app.service.DialogueTurnService import DialogueTurnService
from app.service.TranscriptionLanguageService import TranscriptionLanguageService
from app.utils.RecordingValidationUtils import (
    has_wav_signature,
    is_acceptable_recording_content_type,
)

STREAM_DONE_EVENT_NAME = "done"
INVALID_RECORDING_STATUS = 400
UPSTREAM_TIMEOUT_STATUS = 504
UPSTREAM_UNAVAILABLE_STATUS = 502


class DialogueController:
    def __init__(
        self,
        dialogue_turn_service: DialogueTurnService,
        speech_transcription_repository: SpeechTranscriptionRepository,
        speech_synthesis_repository: SpeechSynthesisRepository,
        application_config: ApplicationConfig,
        transcription_language_service: TranscriptionLanguageService,
    ) -> None:
        self._dialogue_turn_service = dialogue_turn_service
        self._speech_transcription_repository = speech_transcription_repository
        self._speech_synthesis_repository = speech_synthesis_repository
        self._application_config = application_config
        self._transcription_language_service = transcription_language_service
        self.router = APIRouter(prefix="/api/dialogue", tags=["dialogue"])
        self.router.add_api_route(
            path="/transcribe",
            endpoint=self.transcribe_recorded_audio,
            methods=["POST"],
            response_model=TranscriptionResponseDto,
            summary="Transcribes recorded user speech into text",
        )
        self.router.add_api_route(
            path="/turn",
            endpoint=self.process_dialogue_turn,
            methods=["POST"],
            response_model=DialogueTurnResponseDto,
            summary="Returns the tutor reply for one dialogue turn",
        )
        self.router.add_api_route(
            path="/turn/stream",
            endpoint=self.stream_dialogue_turn,
            methods=["POST"],
            response_class=StreamingResponse,
            summary="Streams the tutor reply for one dialogue turn as SSE events",
        )
        self.router.add_api_route(
            path="/synthesize",
            endpoint=self.synthesize_tutor_speech,
            methods=["POST"],
            response_class=Response,
            summary="Synthesizes tutor speech audio for the given text",
        )

    async def transcribe_recorded_audio(
        self,
        recorded_audio: UploadFile,
        transcription_language: TranscriptionLanguage = TranscriptionLanguage.AUTO,
    ) -> TranscriptionResponseDto:
        recorded_audio_bytes = await recorded_audio.read()
        self._validate_recorded_audio(
            recorded_audio_bytes=recorded_audio_bytes,
            recorded_audio_content_type=recorded_audio.content_type,
        )
        try:
            transcription_result = (
                await self._speech_transcription_repository.transcribe_recorded_audio(
                    recorded_audio_bytes=recorded_audio_bytes,
                    recorded_audio_file_name=recorded_audio.filename or "recorded-audio.wav",
                    recorded_audio_content_type=recorded_audio.content_type or "audio/wav",
                    whisper_model=self._application_config.whisper_model,
                    transcription_language=transcription_language,
                )
            )
        except ExternalServiceError as external_service_error:
            raise self._build_transcription_http_error(
                external_service_error
            ) from external_service_error
        transcribed_text = self._transcription_language_service.resolve_transcription_result(
            transcription_result=transcription_result,
            requested_language=transcription_language,
        )
        return TranscriptionResponseDto(
            transcribed_text=transcribed_text,
            detected_language=transcription_result.detected_language,
        )

    def _validate_recorded_audio(
        self, recorded_audio_bytes: bytes, recorded_audio_content_type: str | None
    ) -> None:
        if len(recorded_audio_bytes) == 0:
            raise self._build_audio_validation_error(
                "Recorded audio is empty. Please speak into the microphone"
            )
        if not is_acceptable_recording_content_type(recorded_audio_content_type):
            raise self._build_audio_validation_error(
                "Recorded audio must be a wav file. Please reload the page and try again"
            )
        if not has_wav_signature(recorded_audio_bytes):
            raise self._build_audio_validation_error(
                "Recorded audio is not a valid wav stream. Please reload the page and try again"
            )

    def _build_audio_validation_error(self, detail_text: str) -> HTTPException:
        return HTTPException(status_code=INVALID_RECORDING_STATUS, detail=detail_text)

    def _build_transcription_http_error(
        self, external_service_error: ExternalServiceError
    ) -> HTTPException:
        if external_service_error.failure_kind == ExternalServiceFailureKind.UPSTREAM_TIMEOUT:
            return HTTPException(
                status_code=UPSTREAM_TIMEOUT_STATUS,
                detail="Speech recognition took too long. Please try a shorter phrase",
            )
        if external_service_error.failure_kind == ExternalServiceFailureKind.UPSTREAM_BAD_REQUEST:
            return HTTPException(
                status_code=INVALID_RECORDING_STATUS, detail=external_service_error.detail
            )
        return HTTPException(
            status_code=UPSTREAM_UNAVAILABLE_STATUS,
            detail="Speech recognition service is unavailable. Please try again later",
        )

    async def process_dialogue_turn(
        self, dialogue_turn_request_dto: DialogueTurnRequestDto
    ) -> DialogueTurnResponseDto:
        return await self._dialogue_turn_service.process_dialogue_turn(dialogue_turn_request_dto)

    async def stream_dialogue_turn(
        self, dialogue_turn_request_dto: DialogueTurnRequestDto
    ) -> StreamingResponse:
        return StreamingResponse(
            self._stream_turn_events(dialogue_turn_request_dto),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    async def synthesize_tutor_speech(
        self, speech_synthesis_request_dto: SpeechSynthesisRequestDto
    ) -> Response:
        synthesized_speech_bytes = await self._speech_synthesis_repository.synthesize_speech(
            spoken_text=speech_synthesis_request_dto.text,
            tts_model=self._application_config.tts_model,
            tts_voice=self._application_config.tts_voice,
            speech_speed=self._application_config.speech_speed,
        )
        return Response(
            content=synthesized_speech_bytes,
            media_type="audio/wav",
        )

    async def _stream_turn_events(
        self, dialogue_turn_request_dto: DialogueTurnRequestDto
    ) -> AsyncIterator[str]:
        async for token_text in self._dialogue_turn_service.stream_dialogue_turn(
            dialogue_turn_request_dto
        ):
            yield f"event: token\ndata: {json.dumps(token_text)}\n\n"
        yield f"event: {STREAM_DONE_EVENT_NAME}\ndata: {{}}\n\n"
