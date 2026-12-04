from pydantic import BaseModel

from app.dto.MessageDto import MessageDto
from app.model.TutorLevel import TutorLevel
from app.model.TutorScenario import TutorScenario


class DialogueTurnRequestDto(BaseModel):
    dialogue_history_messages: list[MessageDto]
    user_text: str
    tutor_level: TutorLevel
    tutor_scenario: TutorScenario
