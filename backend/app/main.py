from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config.ApplicationConfig import ApplicationConfig
from app.controller.CorrectionController import CorrectionController
from app.controller.DialogueController import DialogueController
from app.controller.HealthController import HealthController
from app.controller.SessionController import SessionController
from app.controller.TranscribeStreamController import TranscribeStreamController
from app.controller.TutorScenarioController import TutorScenarioController
from app.mapper.CorrectionMapper import CorrectionMapper
from app.repository.BaseHttpClient import BaseHttpClient
from app.repository.ChatCompletionRepository import ChatCompletionRepository
from app.repository.SessionRepository import SessionRepository
from app.repository.SpeechSynthesisRepository import SpeechSynthesisRepository
from app.repository.SpeechTranscriptionRepository import SpeechTranscriptionRepository
from app.service.CorrectionAnalysisService import CorrectionAnalysisService
from app.service.DialogueTurnService import DialogueTurnService
from app.service.HealthService import HealthService
from app.service.SessionService import SessionService
from app.service.TranscriptionLanguageService import TranscriptionLanguageService
from app.service.TutorPromptService import TutorPromptService


@asynccontextmanager
async def application_lifespan(application: FastAPI) -> AsyncIterator[None]:
    base_http_client: BaseHttpClient = application.state.base_http_client
    yield
    await base_http_client.release_client()


def compose_application() -> FastAPI:
    application_config = ApplicationConfig()
    base_http_client = BaseHttpClient(application_config)
    shared_http_client = base_http_client.acquire_client()
    chat_completion_repository = ChatCompletionRepository(
        base_url=application_config.lmstudio_base_url,
        http_client=shared_http_client,
    )
    speech_transcription_repository = SpeechTranscriptionRepository(
        base_url=application_config.speaches_base_url,
        http_client=shared_http_client,
    )
    speech_synthesis_repository = SpeechSynthesisRepository(
        base_url=application_config.speaches_base_url,
        http_client=shared_http_client,
    )
    tutor_prompt_service = TutorPromptService()
    correction_analysis_service = CorrectionAnalysisService(
        chat_completion_repository=chat_completion_repository,
        application_config=application_config,
        correction_mapper=CorrectionMapper(),
    )
    health_service = HealthService(
        chat_completion_repository=chat_completion_repository,
        speech_transcription_repository=speech_transcription_repository,
    )
    dialogue_turn_service = DialogueTurnService(
        chat_completion_repository=chat_completion_repository,
        application_config=application_config,
        tutor_prompt_service=tutor_prompt_service,
    )
    tutor_scenario_controller = TutorScenarioController(tutor_prompt_service)
    correction_controller = CorrectionController(correction_analysis_service)
    health_controller = HealthController(health_service)
    session_controller = SessionController(
        SessionService(SessionRepository(application_config.sessions_database_file_path))
    )
    transcribe_stream_controller = TranscribeStreamController(
        application_config=application_config,
    )
    dialogue_controller = DialogueController(
        dialogue_turn_service=dialogue_turn_service,
        speech_transcription_repository=speech_transcription_repository,
        speech_synthesis_repository=speech_synthesis_repository,
        application_config=application_config,
        transcription_language_service=TranscriptionLanguageService(),
    )

    application = FastAPI(
        title="Speaker Backend",
        version="0.1.0",
        lifespan=application_lifespan,
        telemetry={
            "tracing": False,
            "metrics": False,
            "logs": False,
            "operation_spans": False,
        },
    )
    application.state.base_http_client = base_http_client
    application.add_middleware(
        CORSMiddleware,
        allow_origins=[
            origin.strip()
            for origin in application_config.cors_allow_origins.split(",")
            if origin.strip()
        ],
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Content-Type"],
    )
    application.include_router(health_controller.router)
    application.include_router(health_controller.legacy_router)
    application.include_router(dialogue_controller.router)
    application.include_router(tutor_scenario_controller.router)
    application.include_router(correction_controller.router)
    application.include_router(session_controller.router)
    application.include_router(transcribe_stream_controller.router)
    return application


application = compose_application()
