from app.model.DialogueRole import DialogueRole


class Message:
    def __init__(self, role: DialogueRole, text: str) -> None:
        self._role = role
        self._text = text

    @property
    def role(self) -> DialogueRole:
        return self._role

    @property
    def text(self) -> str:
        return self._text
