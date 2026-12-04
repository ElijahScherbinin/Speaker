from app.model.Message import Message
from app.model.TutorLevel import TutorLevel
from app.model.TutorScenario import TutorScenario


class DialogueSession:
    def __init__(
        self,
        tutor_level: TutorLevel,
        tutor_scenario: TutorScenario,
        dialogue_history_messages: list[Message] | None = None,
    ) -> None:
        self._tutor_level = tutor_level
        self._tutor_scenario = tutor_scenario
        self._dialogue_history_messages: list[Message] = (
            list(dialogue_history_messages) if dialogue_history_messages is not None else []
        )

    @property
    def tutor_level(self) -> TutorLevel:
        return self._tutor_level

    @property
    def tutor_scenario(self) -> TutorScenario:
        return self._tutor_scenario

    @property
    def dialogue_history_messages(self) -> list[Message]:
        return self._dialogue_history_messages

    def append_message(self, message: Message) -> None:
        self._dialogue_history_messages.append(message)
