from app.model.Correction import Correction
from app.model.Message import Message
from app.model.SessionIdentity import SessionIdentity
from app.model.TutorLevel import TutorLevel
from app.model.TutorScenario import TutorScenario


class StoredDialogueSession:
    def __init__(
        self,
        session_identity: SessionIdentity,
        tutor_level: TutorLevel,
        tutor_scenario: TutorScenario,
        messages: list[Message] | None = None,
        corrections: list[Correction] | None = None,
    ) -> None:
        self._session_identity = session_identity
        self._tutor_level = tutor_level
        self._tutor_scenario = tutor_scenario
        self._messages = messages if messages is not None else []
        self._corrections = corrections if corrections is not None else []

    @property
    def session_identity(self) -> SessionIdentity:
        return self._session_identity

    @property
    def session_id(self) -> str:
        return self._session_identity.session_id

    @property
    def started_at_iso(self) -> str:
        return self._session_identity.started_at_iso

    @property
    def tutor_level(self) -> TutorLevel:
        return self._tutor_level

    @property
    def tutor_scenario(self) -> TutorScenario:
        return self._tutor_scenario

    @property
    def messages(self) -> list[Message]:
        return self._messages

    @property
    def corrections(self) -> list[Correction]:
        return self._corrections
