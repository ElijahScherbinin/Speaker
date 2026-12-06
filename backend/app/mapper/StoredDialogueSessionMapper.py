from enum import Enum
from typing import TypeVar

from app.dto.SessionStorageDtos import StoredCorrectionDto, StoredDialogueSessionDto
from app.mapper.CorrectionMapper import CorrectionMapper
from app.mapper.MessageMapper import MessageMapper
from app.model.Correction import Correction
from app.model.CorrectionCategory import CorrectionCategory
from app.model.Message import Message
from app.model.SessionIdentity import SessionIdentity
from app.model.StoredDialogueSession import StoredDialogueSession
from app.model.TutorLevel import TutorLevel
from app.model.TutorScenario import TutorScenario

EnumType = TypeVar("EnumType", bound=Enum)


class StoredDialogueSessionMapper:
    def __init__(self) -> None:
        self._message_mapper = MessageMapper()
        self._correction_mapper = CorrectionMapper()

    def to_domain(self, stored_session_dto: StoredDialogueSessionDto) -> StoredDialogueSession:
        return StoredDialogueSession(
            session_identity=SessionIdentity(
                session_id=stored_session_dto.session_id,
                started_at_iso=stored_session_dto.started_at_iso,
            ),
            tutor_level=self._parse_enum_value(
                stored_session_dto.tutor_level, TutorLevel, TutorLevel.BEGINNER
            ),
            tutor_scenario=self._parse_enum_value(
                stored_session_dto.tutor_scenario, TutorScenario, TutorScenario.FREE_TALK
            ),
            messages=MessageMapper().to_domain_list(stored_session_dto.messages),
            corrections=self._parse_corrections(stored_session_dto.corrections),
        )

    def to_dto(self, stored_session: StoredDialogueSession) -> StoredDialogueSessionDto:
        return StoredDialogueSessionDto(
            session_id=stored_session.session_id,
            started_at_iso=stored_session.started_at_iso,
            tutor_level=stored_session.tutor_level.value,
            tutor_scenario=stored_session.tutor_scenario.value,
            messages=self._message_mapper.to_dto_list(stored_session.messages),
            corrections=[
                StoredCorrectionDto(
                    original_fragment=correction.original_fragment,
                    corrected_text=correction.corrected_text,
                    explanation_text=correction.explanation_text,
                    correction_category=correction.correction_category.value,
                )
                for correction in stored_session.corrections
            ],
        )

    def _parse_enum_value(
        self, enum_value: str, enum_type: type[EnumType], default_value: EnumType
    ) -> EnumType:
        try:
            return enum_type(enum_value)
        except ValueError:
            return default_value

    def _parse_corrections(
        self, stored_correction_dtos: list[StoredCorrectionDto]
    ) -> list[Correction]:
        parsed_corrections: list[Correction] = []
        for stored_correction_dto in stored_correction_dtos:
            correction_category = self._parse_enum_value(
                stored_correction_dto.correction_category.lower(),
                CorrectionCategory,
                CorrectionCategory.GRAMMAR,
            )
            parsed_corrections.append(
                Correction(
                    original_fragment=stored_correction_dto.original_fragment,
                    corrected_text=stored_correction_dto.corrected_text,
                    explanation_text=stored_correction_dto.explanation_text,
                    correction_category=correction_category,
                )
            )
        return parsed_corrections
