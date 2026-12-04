from pydantic import BaseModel


class TranscriptionResponseDto(BaseModel):
    transcribed_text: str
