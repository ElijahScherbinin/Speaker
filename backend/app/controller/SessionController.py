from fastapi import APIRouter, HTTPException

from app.dto.SessionStorageDtos import (
    SessionListResponseDto,
    StoredDialogueSessionDto,
)
from app.mapper.StoredDialogueSessionMapper import StoredDialogueSessionMapper
from app.service.SessionService import SessionService, UnknownSessionError

UNKNOWN_SESSION_STATUS = 404


class SessionController:
    def __init__(self, session_service: SessionService) -> None:
        self._session_service = session_service
        self._stored_session_mapper = StoredDialogueSessionMapper()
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
        stored_sessions = self._session_service.collect_session_history()
        return SessionListResponseDto(
            sessions=[
                self._stored_session_mapper.to_dto(stored_session)
                for stored_session in stored_sessions
            ]
        )

    async def save_session(
        self, stored_session_dto: StoredDialogueSessionDto
    ) -> StoredDialogueSessionDto:
        stored_session = self._stored_session_mapper.to_domain(stored_session_dto)
        self._session_service.save_session(stored_session)
        return self._stored_session_mapper.to_dto(stored_session)

    async def delete_session(self, session_id: str) -> dict[str, str]:
        try:
            self._session_service.delete_session(session_id)
        except UnknownSessionError as unknown_session_error:
            raise HTTPException(
                status_code=UNKNOWN_SESSION_STATUS, detail=str(unknown_session_error)
            ) from unknown_session_error
        return {"deleted": session_id}
