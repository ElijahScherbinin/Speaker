from pydantic import BaseModel


class SpeechSynthesisRequestDto(BaseModel):
    text: str
