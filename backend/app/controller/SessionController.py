from fastapi import APIRouter, HTTPException

from app.dto.SessionStorageDtos import (
    SessionListResponseDto,
    StoredDialogueSessionDto,
)
from app.repository.SessionRepository import SessionRepository

UNKNOWN_SESSION_STATUS = 404


class SessionController:
    def __init__(self, session_repository: SessionRepository) -> None:
        self._session_repository = session_repository
        self.router = APIRouter(prefix="/api/sessions", tags=["sessions"])
        self.router.add_api_route(
            path="",
            endpoint=self.collect_session_history,
            methods=["GET"],
            response_model=SessionListResponseDto,
            summary="Returns all stored dialogue sessions, newest first",
        )
        self.router.add_api_route(
            path="",
            endpoint=self.save_session,
            methods=["PUT"],
            response_model=StoredDialogueSessionDto,
            summary="Stores or replaces a dialogue session by its id",
        )
        self.router.add_api_route(
            path="/{session_id}",
            endpoint=self.delete_session,
            methods=["DELETE"],
            summary="Deletes a stored dialogue session",
        )

    async def collect_session_history(self) -> SessionListResponseDto:
        return SessionListResponseDto(sessions=self._session_repository.load_session_history())

    async def save_session(
        self, stored_session_dto: StoredDialogueSessionDto
    ) -> StoredDialogueSessionDto:
        self._session_repository.save_session(stored_session_dto)
        return stored_session_dto

    async def delete_session(self, session_id: str) -> dict[str, str]:
        existing_session_ids = [
            stored_session_dto.session_id
            for stored_session_dto in self._session_repository.load_session_history()
        ]
        if session_id not in existing_session_ids:
            raise HTTPException(status_code=UNKNOWN_SESSION_STATUS, detail="Session not found")
        self._session_repository.delete_session(session_id)
        return {"deleted": session_id}
