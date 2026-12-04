from pydantic import BaseModel


class DialogueTurnStreamEventDto(BaseModel):
    event: str
    text: str | None = None
