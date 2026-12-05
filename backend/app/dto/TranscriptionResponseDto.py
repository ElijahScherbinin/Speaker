from pydantic import BaseModel


class TranscriptionResponseDto(BaseModel):
    transcribed_text: str
    detected_language: str | None = None
