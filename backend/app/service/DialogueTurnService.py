from collections.abc import AsyncIterator

from app.config.ApplicationConfig import ApplicationConfig
from app.dto.DialogueTurnRequestDto import DialogueTurnRequestDto
from app.dto.DialogueTurnResponseDto import DialogueTurnResponseDto
from app.mapper.MessageMapper import MessageMapper
from app.model.DialogueRole import DialogueRole
from app.model.DialogueSession import DialogueSession
from app.model.Message import Message
from app.repository.ChatCompletionRepository import ChatCompletionRepository
from app.service.TutorPromptService import TutorPromptService


class DialogueTurnService:
    def __init__(
        self,
        chat_completion_repository: ChatCompletionRepository,
        application_config: ApplicationConfig,
        tutor_prompt_service: TutorPromptService,
    ) -> None:
        self._chat_completion_repository = chat_completion_repository
        self._application_config = application_config
        self._tutor_prompt_service = tutor_prompt_service
        self._message_mapper = MessageMapper()

    async def process_dialogue_turn(
        self, dialogue_turn_request_dto: DialogueTurnRequestDto
    ) -> DialogueTurnResponseDto:
        tutor_text_parts: list[str] = []
        async for token_text in self.stream_dialogue_turn(dialogue_turn_request_dto):
            tutor_text_parts.append(token_text)
        return DialogueTurnResponseDto(tutor_text="".join(tutor_text_parts))

    async def stream_dialogue_turn(
        self, dialogue_turn_request_dto: DialogueTurnRequestDto
    ) -> AsyncIterator[str]:
        dialogue_history_messages = self._message_mapper.to_domain_list(
            dialogue_turn_request_dto.dialogue_history_messages
        )
        user_message = Message(role=DialogueRole.USER, text=dialogue_turn_request_dto.user_text)
        dialogue_session = DialogueSession(
            tutor_level=dialogue_turn_request_dto.tutor_level,
            tutor_scenario=dialogue_turn_request_dto.tutor_scenario,
            dialogue_history_messages=[*dialogue_history_messages, user_message],
        )
        async for token_text in self._chat_completion_repository.stream_chat_completion(
            system_prompt=self._tutor_prompt_service.build_system_prompt(
                dialogue_session.tutor_level,
                dialogue_session.tutor_scenario,
                dialogue_turn_request_dto.tutor_correction_mode,
            ),
            dialogue_messages=dialogue_session.dialogue_history_messages,
            llm_model=self._application_config.llm_model,
            llm_temperature=self._application_config.llm_temperature,
        ):
            yield token_text
