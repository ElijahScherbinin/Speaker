from enum import StrEnum


class ServiceName(StrEnum):
    LLM_SERVER = "llama-server"
    TTS_SERVER = "llama-tts-server"
    STT_SERVER = "whisper-server"
