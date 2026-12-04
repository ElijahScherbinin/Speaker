from httpx import AsyncClient

from app.model.ServiceName import ServiceName
from app.repository.ExternalServiceRepository import ExternalServiceRepository


class SpeechTranscriptionRepository(ExternalServiceRepository):
    def __init__(self, base_url: str, http_client: AsyncClient) -> None:
        super().__init__(ServiceName.SPEACHES, base_url, http_client)

    async def transcribe_recorded_audio(
        self,
        recorded_audio_bytes: bytes,
        recorded_audio_file_name: str,
        recorded_audio_content_type: str,
        whisper_model: str,
    ) -> str:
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
        if not isinstance(transcribed_text, str):
            raise ValueError("Speaches returned no transcription text")
        return transcribed_text

    def _build_health_url(self) -> str:
        return f"{self._base_url.split('/v1')[0]}/health"
