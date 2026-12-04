from pydantic import BaseModel

from app.model.DialogueRole import DialogueRole


class MessageDto(BaseModel):
    role: DialogueRole
    text: str
