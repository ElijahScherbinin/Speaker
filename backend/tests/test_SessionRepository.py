from pathlib import Path

import pytest

from app.dto.SessionStorageDtos import StoredDialogueSessionDto
from app.mapper.StoredDialogueSessionMapper import StoredDialogueSessionMapper
from app.model.Correction import Correction
from app.model.CorrectionCategory import CorrectionCategory
from app.model.DialogueRole import DialogueRole
from app.model.Message import Message
from app.model.SessionIdentity import SessionIdentity
from app.model.StoredDialogueSession import StoredDialogueSession
from app.model.TutorLevel import TutorLevel
from app.model.TutorScenario import TutorScenario
from app.repository.SessionRepository import SessionRepository
from app.service.SessionService import SessionService, UnknownSessionError


def build_stored_session(session_id: str, started_at_iso: str) -> StoredDialogueSession:
    return StoredDialogueSession(
        session_identity=SessionIdentity(
            session_id=session_id,
            started_at_iso=started_at_iso,
        ),
        tutor_level=TutorLevel.BEGINNER,
        tutor_scenario=TutorScenario.FREE_TALK,
        messages=[Message(role=DialogueRole.USER, text="Hello")],
        corrections=[
            Correction(
                original_fragment="i am",
                corrected_text="I am",
                explanation_text="Capitalize I",
                correction_category=CorrectionCategory.GRAMMAR,
            )
        ],
    )


@pytest.fixture()
def session_repository(tmp_path: Path) -> SessionRepository:
    return SessionRepository(tmp_path / "test-sessions.db")


class TestSessionRepository:
    def test_empty_database_returns_empty_history(
        self, session_repository: SessionRepository
    ) -> None:
        assert session_repository.load_session_history() == []

    def test_saved_session_is_loaded_back(self, session_repository: SessionRepository) -> None:
        stored_session_mapper = StoredDialogueSessionMapper()
        stored_session = build_stored_session("session-1", "2026-12-06T10:00:00Z")
        session_repository.save_session(stored_session)
        loaded_history = session_repository.load_session_history()
        assert len(loaded_history) == 1
        assert stored_session_mapper.to_dto(loaded_history[0]) == stored_session_mapper.to_dto(
            stored_session
        )

    def test_saving_same_session_id_replaces_old_payload(
        self, session_repository: SessionRepository
    ) -> None:
        first_session = build_stored_session("session-1", "2026-12-06T10:00:00Z")
        session_repository.save_session(first_session)
        replaced_session = build_stored_session("session-1", "2026-12-06T11:00:00Z")
        session_repository.save_session(replaced_session)
        loaded_history = session_repository.load_session_history()
        assert len(loaded_history) == 1
        assert loaded_history[0].started_at_iso == "2026-12-06T11:00:00Z"

    def test_history_is_ordered_newest_first(self, session_repository: SessionRepository) -> None:
        session_repository.save_session(build_stored_session("older", "2026-12-06T10:00:00Z"))
        session_repository.save_session(build_stored_session("newer", "2026-12-06T12:00:00Z"))
        session_repository.save_session(build_stored_session("middle", "2026-12-06T11:00:00Z"))
        loaded_history = session_repository.load_session_history()
        assert [stored_session.session_id for stored_session in loaded_history] == [
            "newer",
            "middle",
            "older",
        ]

    def test_deleted_session_disappears_from_history(
        self, session_repository: SessionRepository
    ) -> None:
        first_session = build_stored_session("session-1", "2026-12-06T10:00:00Z")
        session_repository.save_session(first_session)
        second_session = build_stored_session("session-2", "2026-12-06T11:00:00Z")
        session_repository.save_session(second_session)
        session_repository.delete_session("session-1")
        loaded_history = session_repository.load_session_history()
        assert [stored_session.session_id for stored_session in loaded_history] == ["session-2"]

    def test_history_is_trimmed_to_limit(self, tmp_path: Path) -> None:
        session_repository = SessionRepository(tmp_path / "trim.db")
        expected_stored_session_count = 200
        for session_index in range(205):
            started_minute = session_index % 60
            started_hour = session_index // 60
            started_at_iso = f"2026-01-01T{started_hour:02d}:{started_minute:02d}:00Z"
            session_repository.save_session(
                build_stored_session(f"session-{session_index}", started_at_iso)
            )
        loaded_history = session_repository.load_session_history()
        assert len(loaded_history) == expected_stored_session_count

    def test_stored_payload_matches_dto_schema(self, tmp_path: Path) -> None:
        session_repository = SessionRepository(tmp_path / "schema.db")
        session_repository.save_session(build_stored_session("session-1", "2026-12-06T10:00:00Z"))
        cursor = session_repository._connection.execute(
            "SELECT session_payload FROM dialogue_sessions WHERE session_id = 'session-1'"
        )
        session_payload = cursor.fetchall()[0][0]
        parsed_payload = StoredDialogueSessionDto.model_validate_json(session_payload)
        assert parsed_payload.tutor_level == "beginner"
        assert parsed_payload.messages[0].role == DialogueRole.USER


class TestSessionService:
    def test_delete_unknown_session_raises_unknown_session_error(
        self, session_repository: SessionRepository
    ) -> None:
        session_service = SessionService(session_repository)
        with pytest.raises(UnknownSessionError):
            session_service.delete_session("missing-session")

    def test_delete_existing_session_succeeds(self, session_repository: SessionRepository) -> None:
        session_service = SessionService(session_repository)
        session_service.save_session(build_stored_session("session-1", "2026-12-06T10:00:00Z"))
        session_service.delete_session("session-1")
        assert session_service.collect_session_history() == []


class TestStoredDialogueSessionMapper:
    def test_round_trip_preserves_session(self) -> None:
        stored_session_mapper = StoredDialogueSessionMapper()
        stored_session = build_stored_session("session-1", "2026-12-06T10:00:00Z")

        stored_session_dto = stored_session_mapper.to_dto(stored_session)
        restored_session = stored_session_mapper.to_domain(stored_session_dto)

        assert restored_session.session_id == stored_session.session_id
        assert restored_session.started_at_iso == stored_session.started_at_iso
        assert restored_session.tutor_level == stored_session.tutor_level
        assert restored_session.tutor_scenario == stored_session.tutor_scenario
        assert len(restored_session.messages) == 1
        assert restored_session.messages[0].role == DialogueRole.USER
        assert len(restored_session.corrections) == 1
        assert restored_session.corrections[0].correction_category == CorrectionCategory.GRAMMAR

    def test_invalid_enum_values_fall_back_to_defaults(self) -> None:
        stored_session_mapper = StoredDialogueSessionMapper()
        broken_session_dto = StoredDialogueSessionDto(
            session_id="session-2",
            started_at_iso="2026-12-06T10:00:00Z",
            tutor_level="not-a-level",
            tutor_scenario="not-a-scenario",
            messages=[],
            corrections=[],
        )

        restored_session = stored_session_mapper.to_domain(broken_session_dto)

        assert restored_session.tutor_level == TutorLevel.BEGINNER
        assert restored_session.tutor_scenario == TutorScenario.FREE_TALK
