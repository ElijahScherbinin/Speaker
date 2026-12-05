import httpx

from app.model.ExternalServiceError import ExternalServiceError, ExternalServiceFailureKind
from app.model.ServiceName import ServiceName
from app.repository.ExternalServiceRepository import ExternalServiceRepository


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
    ) -> str:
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
                data={"model": whisper_model},
            )
            response.raise_for_status()
            transcribed_text = response.json().get("text")
        except httpx.TimeoutException as timeout_error:
            raise self._build_timeout_error() from timeout_error
        except httpx.TransportError as transport_error:
            raise self._build_unavailable_error(transport_error) from transport_error
        except httpx.HTTPStatusError as status_error:
            raise self._build_status_error(status_error) from status_error
        if not isinstance(transcribed_text, str):
            raise self._build_bad_response_error()
        return transcribed_text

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
            detail=str(transport_error)[:200],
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
            detail=status_error.response.text[:200],
        )

    def _build_bad_response_error(self) -> ExternalServiceError:
        return ExternalServiceError(
            service_name=ServiceName.SPEACHES.value,
            failure_kind=ExternalServiceFailureKind.UPSTREAM_BAD_RESPONSE,
            detail="Speaches returned no transcription text",
        )

    def _build_health_url(self) -> str:
        return f"{self._base_url.split('/v1')[0]}/health"
