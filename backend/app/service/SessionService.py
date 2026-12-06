from app.mapper.StoredDialogueSessionMapper import StoredDialogueSessionMapper
from app.model.StoredDialogueSession import StoredDialogueSession
from app.repository.SessionRepository import SessionRepository


class UnknownSessionError(Exception):
    def __init__(self, session_id: str) -> None:
        self.session_id = session_id
        super().__init__(f"Session '{session_id}' not found")


class SessionService:
    def __init__(self, session_repository: SessionRepository) -> None:
        self._session_repository = session_repository
        self._stored_session_mapper = StoredDialogueSessionMapper()

    def collect_session_history(self) -> list[StoredDialogueSession]:
        return self._session_repository.load_session_history()

    def save_session(self, stored_session: StoredDialogueSession) -> None:
        self._session_repository.save_session(stored_session)

    def delete_session(self, deleted_session_id: str) -> None:
        stored_session_ids = [
            stored_session.session_id
            for stored_session in self._session_repository.load_session_history()
        ]
        if deleted_session_id not in stored_session_ids:
            raise UnknownSessionError(deleted_session_id)
        self._session_repository.delete_session(deleted_session_id)
