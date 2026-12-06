import sqlite3
import threading
from pathlib import Path

from app.dto.SessionStorageDtos import StoredDialogueSessionDto
from app.mapper.StoredDialogueSessionMapper import StoredDialogueSessionMapper
from app.model.StoredDialogueSession import StoredDialogueSession

MAX_STORED_SESSIONS = 200


class SessionRepository:
    def __init__(self, database_file_path: Path) -> None:
        self._stored_session_mapper = StoredDialogueSessionMapper()
        self._database_lock = threading.Lock()
        database_file_path.parent.mkdir(parents=True, exist_ok=True)
        self._connection = sqlite3.connect(
            database_file_path, check_same_thread=False, isolation_level=None
        )
        self._connection.execute(
            """
            CREATE TABLE IF NOT EXISTS dialogue_sessions (
                session_id TEXT PRIMARY KEY,
                started_at_iso TEXT NOT NULL,
                session_payload TEXT NOT NULL
            )
            """
        )

    def load_session_history(self) -> list[StoredDialogueSession]:
        with self._database_lock:
            cursor = self._connection.execute(
                "SELECT session_payload FROM dialogue_sessions ORDER BY started_at_iso DESC"
            )
            stored_sessions: list[StoredDialogueSession] = []
            for (session_payload,) in cursor.fetchall():
                stored_session_dto = StoredDialogueSessionDto.model_validate_json(session_payload)
                stored_sessions.append(self._stored_session_mapper.to_domain(stored_session_dto))
            return stored_sessions

    def save_session(self, stored_session: StoredDialogueSession) -> None:
        stored_session_dto = self._stored_session_mapper.to_dto(stored_session)
        with self._database_lock:
            self._connection.execute(
                "DELETE FROM dialogue_sessions WHERE session_id = ?",
                (stored_session.session_id,),
            )
            self._connection.execute(
                """
                INSERT INTO dialogue_sessions (session_id, started_at_iso, session_payload)
                VALUES (?, ?, ?)
                """,
                (
                    stored_session.session_id,
                    stored_session.started_at_iso,
                    stored_session_dto.model_dump_json(),
                ),
            )
            self._trim_session_history()

    def delete_session(self, deleted_session_id: str) -> None:
        with self._database_lock:
            self._connection.execute(
                "DELETE FROM dialogue_sessions WHERE session_id = ?", (deleted_session_id,)
            )

    def _trim_session_history(self) -> None:
        self._connection.execute(
            """
            DELETE FROM dialogue_sessions WHERE session_id NOT IN (
                SELECT session_id FROM dialogue_sessions ORDER BY started_at_iso DESC LIMIT ?
            )
            """,
            (MAX_STORED_SESSIONS,),
        )
