import httpx

from app.model.ExternalServiceError import ExternalServiceError, ExternalServiceFailureKind
from app.model.ServiceName import ServiceName
from app.model.TranscriptionLanguage import TranscriptionLanguage
from app.model.TranscriptionResult import TranscriptionResult
from app.model.TranscriptionSegment import TranscriptionSegment
from app.repository.ExternalServiceRepository import ExternalServiceRepository

MAX_SEGMENT_DETAIL_LENGTH = 200
BILINGUAL_PROMPT_TEXT = "The speaker mixes Russian and English in one sentence."


class SpeechTranscriptionRepository(ExternalServiceRepository):
    UPSTREAM_BAD_REQUEST_STATUS: int = 400
    UPSTREAM_TIMEOUT_STATUSES: tuple[int, ...] = (408, 429)

    def __init__(self, base_url: str, http_client: httpx.AsyncClient) -> None:
        super().__init__(ServiceName.SPEACHES, base_url, http_client)

    async def transcribe_recorded_audio(
        self,
        recorded_audio_bytes: bytes,
        recorded_audio_file_name: str,
        recorded_audio_content_type: str,
        whisper_model: str,
        transcription_language: TranscriptionLanguage,
    ) -> TranscriptionResult:
        request_language_code = self._obtain_request_language_code(transcription_language)
        transcription_form_data: dict[str, str] = {
            "model": whisper_model,
            "response_format": "verbose_json",
            "condition_on_previous_text": "false",
        }
        if request_language_code is not None:
            transcription_form_data["language"] = request_language_code
        else:
            transcription_form_data["prompt"] = BILINGUAL_PROMPT_TEXT
        try:
            response = await self._http_client.post(
                f"{self._base_url}/audio/transcriptions",
                files={
                    "file": (
                        recorded_audio_file_name,
                        recorded_audio_bytes,
                        recorded_audio_content_type,
                    )
                },
                data=transcription_form_data,
            )
            response.raise_for_status()
            response_payload = response.json()
        except httpx.TimeoutException as timeout_error:
            raise self._build_timeout_error() from timeout_error
        except httpx.TransportError as transport_error:
            raise self._build_unavailable_error(transport_error) from transport_error
        except httpx.HTTPStatusError as status_error:
            raise self._build_status_error(status_error) from status_error
        return self._parse_transcription_result(response_payload)

    def _obtain_request_language_code(
        self, transcription_language: TranscriptionLanguage
    ) -> str | None:
        if transcription_language == TranscriptionLanguage.AUTO:
            return None
        return transcription_language.value

    def _parse_transcription_result(self, response_payload: object) -> TranscriptionResult:
        if not isinstance(response_payload, dict):
            raise self._build_bad_response_error()
        parsed_segments = self._parse_segments(response_payload.get("segments", []))
        raw_detected_language = response_payload.get("language")
        detected_language = (
            raw_detected_language if isinstance(raw_detected_language, str) else None
        )
        top_level_text = response_payload.get("text")
        if not isinstance(top_level_text, str):
            top_level_text = " ".join(segment.text for segment in parsed_segments).strip()
        return TranscriptionResult(
            text=top_level_text,
            detected_language=detected_language,
            segments=parsed_segments,
        )

    def _parse_segments(self, raw_segment_list: object) -> list[TranscriptionSegment]:
        if not isinstance(raw_segment_list, list):
            return []
        parsed_segments: list[TranscriptionSegment] = []
        for raw_segment in raw_segment_list:
            if not isinstance(raw_segment, dict):
                continue
            segment_text = raw_segment.get("text")
            if not isinstance(segment_text, str):
                continue
            parsed_segments.append(
                TranscriptionSegment(
                    text=segment_text,
                    no_speech_prob=self._obtain_segment_float(raw_segment, "no_speech_prob", 0.0),
                    avg_logprob=self._obtain_segment_float(raw_segment, "avg_logprob", 0.0),
                )
            )
        return parsed_segments

    def _obtain_segment_float(
        self, raw_segment: dict[str, object], field_name: str, default_value: float
    ) -> float:
        field_value = raw_segment.get(field_name)
        if isinstance(field_value, (int, float)):
            return float(field_value)
        return default_value

    def _build_timeout_error(self) -> ExternalServiceError:
        return ExternalServiceError(
            service_name=ServiceName.SPEACHES.value,
            failure_kind=ExternalServiceFailureKind.UPSTREAM_TIMEOUT,
            detail="Speaches did not respond in time",
        )

    def _build_unavailable_error(self, transport_error: httpx.HTTPError) -> ExternalServiceError:
        return ExternalServiceError(
            service_name=ServiceName.SPEACHES.value,
            failure_kind=ExternalServiceFailureKind.UPSTREAM_UNAVAILABLE,
            detail=str(transport_error)[:MAX_SEGMENT_DETAIL_LENGTH],
        )

    def _build_status_error(self, status_error: httpx.HTTPStatusError) -> ExternalServiceError:
        response_status_code = status_error.response.status_code
        if response_status_code == self.UPSTREAM_BAD_REQUEST_STATUS:
            failure_kind = ExternalServiceFailureKind.UPSTREAM_BAD_REQUEST
        elif response_status_code in self.UPSTREAM_TIMEOUT_STATUSES:
            failure_kind = ExternalServiceFailureKind.UPSTREAM_TIMEOUT
        else:
            failure_kind = ExternalServiceFailureKind.UPSTREAM_UNAVAILABLE
        return ExternalServiceError(
            service_name=ServiceName.SPEACHES.value,
            failure_kind=failure_kind,
            detail=status_error.response.text[:MAX_SEGMENT_DETAIL_LENGTH],
        )

    def _build_bad_response_error(self) -> ExternalServiceError:
        return ExternalServiceError(
            service_name=ServiceName.SPEACHES.value,
            failure_kind=ExternalServiceFailureKind.UPSTREAM_BAD_RESPONSE,
            detail="Speaches returned no transcription text",
        )

    def _build_health_url(self) -> str:
        return f"{self._base_url.split('/v1')[0]}/health"
