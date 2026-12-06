from pathlib import Path

import pytest

from app.dto.SessionStorageDtos import MessageDto, StoredCorrectionDto, StoredDialogueSessionDto
from app.repository.SessionRepository import SessionRepository


def build_stored_session_dto(session_id: str, started_at_iso: str) -> StoredDialogueSessionDto:
    return StoredDialogueSessionDto(
        session_id=session_id,
        started_at_iso=started_at_iso,
        tutor_level="beginner",
        tutor_scenario="free_talk",
        messages=[MessageDto(role="user", text="Hello")],
        corrections=[
            StoredCorrectionDto(
                original_fragment="i am",
                corrected_text="I am",
                explanation_text="Capitalize I",
                correction_category="grammar",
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
        stored_session_dto = build_stored_session_dto("session-1", "2026-12-06T10:00:00Z")
        session_repository.save_session(stored_session_dto)
        assert session_repository.load_session_history() == [stored_session_dto]

    def test_saving_same_session_id_replaces_old_payload(
        self, session_repository: SessionRepository
    ) -> None:
        first_session_dto = build_stored_session_dto("session-1", "2026-12-06T10:00:00Z")
        session_repository.save_session(first_session_dto)
        replaced_session_dto = build_stored_session_dto("session-1", "2026-12-06T11:00:00Z")
        session_repository.save_session(replaced_session_dto)
        loaded_history = session_repository.load_session_history()
        assert len(loaded_history) == 1
        assert loaded_history[0].started_at_iso == "2026-12-06T11:00:00Z"

    def test_history_is_ordered_newest_first(self, session_repository: SessionRepository) -> None:
        session_repository.save_session(build_stored_session_dto("older", "2026-12-06T10:00:00Z"))
        session_repository.save_session(build_stored_session_dto("newer", "2026-12-06T12:00:00Z"))
        session_repository.save_session(build_stored_session_dto("middle", "2026-12-06T11:00:00Z"))
        loaded_history = session_repository.load_session_history()
        assert [session.session_id for session in loaded_history] == ["newer", "middle", "older"]

    def test_deleted_session_disappears_from_history(
        self, session_repository: SessionRepository
    ) -> None:
        first_session_dto = build_stored_session_dto("session-1", "2026-12-06T10:00:00Z")
        session_repository.save_session(first_session_dto)
        second_session_dto = build_stored_session_dto("session-2", "2026-12-06T11:00:00Z")
        session_repository.save_session(second_session_dto)
        session_repository.delete_session("session-1")
        loaded_history = session_repository.load_session_history()
        assert [session.session_id for session in loaded_history] == ["session-2"]

    def test_history_is_trimmed_to_limit(self, tmp_path: Path) -> None:
        session_repository = SessionRepository(tmp_path / "trim.db")
        expected_stored_session_count = 200
        for session_index in range(205):
            started_minute = session_index % 60
            started_hour = session_index // 60
            started_at_iso = f"2026-01-01T{started_hour:02d}:{started_minute:02d}:00Z"
            session_repository.save_session(
                build_stored_session_dto(f"session-{session_index}", started_at_iso)
            )
        loaded_history = session_repository.load_session_history()
        assert len(loaded_history) == expected_stored_session_count
