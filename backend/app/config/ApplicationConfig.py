from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class ApplicationConfig(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="", extra="ignore")

    llm_base_url: str = "http://llama-server:8080/v1"
    tts_base_url: str = "http://llama-tts-server:8080/v1"
    stt_base_url: str = "http://whisper-server:8080"
    tts_voice: str = "af_heart"
    speech_speed: float = 1.0
    llm_model: str = "lmstudio-community/gemma-4-E4B-it-GGUF"
    llm_temperature: float = 0.7
    request_timeout_seconds: float = 30.0
    cors_allow_origins: str = "http://localhost:8080,http://127.0.0.1:8080,http://localhost:5173"
    sessions_database_file_path: Path = Path("/data/speaker-sessions.db")
