from pydantic import BaseModel


class DialogueTurnResponseDto(BaseModel):
    tutor_text: str
