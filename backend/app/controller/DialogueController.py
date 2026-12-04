import json
from collections.abc import AsyncIterator

from fastapi import APIRouter, Response, UploadFile
from fastapi.responses import StreamingResponse

from app.config.ApplicationConfig import ApplicationConfig
from app.dto.DialogueTurnRequestDto import DialogueTurnRequestDto
from app.dto.DialogueTurnResponseDto import DialogueTurnResponseDto
from app.dto.SpeechSynthesisRequestDto import SpeechSynthesisRequestDto
from app.dto.TranscriptionResponseDto import TranscriptionResponseDto
from app.repository.SpeechSynthesisRepository import SpeechSynthesisRepository
from app.repository.SpeechTranscriptionRepository import SpeechTranscriptionRepository
from app.service.DialogueTurnService import DialogueTurnService

STREAM_DONE_EVENT_NAME = "done"


class DialogueController:
    def __init__(
        self,
        dialogue_turn_service: DialogueTurnService,
        speech_transcription_repository: SpeechTranscriptionRepository,
        speech_synthesis_repository: SpeechSynthesisRepository,
        application_config: ApplicationConfig,
    ) -> None:
        self._dialogue_turn_service = dialogue_turn_service
        self._speech_transcription_repository = speech_transcription_repository
        self._speech_synthesis_repository = speech_synthesis_repository
        self._application_config = application_config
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
        self, recorded_audio: UploadFile
    ) -> TranscriptionResponseDto:
        recorded_audio_bytes = await recorded_audio.read()
        transcribed_text = await self._speech_transcription_repository.transcribe_recorded_audio(
            recorded_audio_bytes=recorded_audio_bytes,
            recorded_audio_file_name=recorded_audio.filename or "recorded-audio.wav",
            recorded_audio_content_type=recorded_audio.content_type or "audio/wav",
            whisper_model=self._application_config.whisper_model,
        )
        return TranscriptionResponseDto(transcribed_text=transcribed_text)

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
