from httpx import AsyncClient

from app.model.ServiceName import ServiceName
from app.repository.ExternalServiceRepository import ExternalServiceRepository


class SpeechSynthesisRepository(ExternalServiceRepository):
    def __init__(self, base_url: str, http_client: AsyncClient) -> None:
        super().__init__(ServiceName.TTS_SERVER, base_url, http_client)

    async def synthesize_speech(
        self,
        spoken_text: str,
        tts_voice: str,
        speech_speed: float,
    ) -> bytes:
        response = await self._http_client.post(
            f"{self._base_url}/audio/speech",
            json={
                "input": spoken_text,
                "voice": tts_voice,
                "response_format": "wav",
                "speed": speech_speed,
            },
        )
        response.raise_for_status()
        return response.read()

    def _build_health_url(self) -> str:
        return f"{self._base_url.split('/v1')[0]}/health"
