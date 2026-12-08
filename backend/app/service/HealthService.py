from app.dto.HealthReportDto import HealthReportDto
from app.mapper.HealthReportMapper import HealthReportMapper
from app.repository.ChatCompletionRepository import ChatCompletionRepository
from app.repository.SpeechSynthesisRepository import SpeechSynthesisRepository
from app.repository.SpeechTranscriptionRepository import SpeechTranscriptionRepository


class HealthService:
    def __init__(
        self,
        chat_completion_repository: ChatCompletionRepository,
        speech_synthesis_repository: SpeechSynthesisRepository,
        speech_transcription_repository: SpeechTranscriptionRepository,
    ) -> None:
        self._health_report_mapper = HealthReportMapper()
        self._chat_completion_repository = chat_completion_repository
        self._speech_synthesis_repository = speech_synthesis_repository
        self._speech_transcription_repository = speech_transcription_repository

    async def collect_health_report(self) -> HealthReportDto:
        chat_completion_health = await self._chat_completion_repository.fetch_service_health()
        speech_synthesis_health = await self._speech_synthesis_repository.fetch_service_health()
        speech_transcription_health = (
            await self._speech_transcription_repository.fetch_service_health()
        )
        return self._health_report_mapper.to_dto(
            [
                chat_completion_health,
                speech_synthesis_health,
                speech_transcription_health,
            ]
        )
