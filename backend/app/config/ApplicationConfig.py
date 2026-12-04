from pydantic_settings import BaseSettings, SettingsConfigDict


class ApplicationConfig(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="", extra="ignore")

    lmstudio_base_url: str = "http://host.docker.internal:1234/v1"
    speaches_base_url: str = "http://speaches:8000/v1"
    whisper_model: str = "Systran/faster-whisper-small.en"
    tts_model: str = "hexgrad/Kokoro-82M"
    tts_voice: str = "af_heart"
    llm_model: str = "llama-3.1-8b-instruct"
    request_timeout_seconds: float = 60.0
