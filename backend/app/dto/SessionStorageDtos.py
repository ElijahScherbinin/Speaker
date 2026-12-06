from pydantic import BaseModel, Field

from app.dto.MessageDto import MessageDto

__all__ = [
    "MessageDto",
    "SessionListResponseDto",
    "StoredCorrectionDto",
    "StoredDialogueSessionDto",
]

MAX_MESSAGE_TEXT_LENGTH = 4000
MAX_CORRECTION_FRAGMENT_LENGTH = 1000


class StoredCorrectionDto(BaseModel):
    original_fragment: str = Field(max_length=MAX_CORRECTION_FRAGMENT_LENGTH)
    corrected_text: str = Field(max_length=MAX_CORRECTION_FRAGMENT_LENGTH)
    explanation_text: str = Field(max_length=MAX_CORRECTION_FRAGMENT_LENGTH)
    correction_category: str = Field(max_length=50)


class StoredDialogueSessionDto(BaseModel):
    session_id: str = Field(max_length=100)
    started_at_iso: str = Field(max_length=50)
    tutor_level: str = Field(max_length=30)
    tutor_scenario: str = Field(max_length=50)
    messages: list[MessageDto]
    corrections: list[StoredCorrectionDto]


class SessionListResponseDto(BaseModel):
    sessions: list[StoredDialogueSessionDto]
