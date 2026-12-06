class SessionIdentity:
    def __init__(self, session_id: str, started_at_iso: str) -> None:
        self._session_id = session_id
        self._started_at_iso = started_at_iso

    @property
    def session_id(self) -> str:
        return self._session_id

    @property
    def started_at_iso(self) -> str:
        return self._started_at_iso
