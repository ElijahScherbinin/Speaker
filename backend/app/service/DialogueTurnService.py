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
    ) -> None:
        self._chat_completion_repository = chat_completion_repository
        self._application_config = application_config
        self._tutor_prompt_service = TutorPromptService()
        self._message_mapper = MessageMapper()

    async def process_dialogue_turn(
        self, dialogue_turn_request_dto: DialogueTurnRequestDto
    ) -> DialogueTurnResponseDto:
        dialogue_history_messages = self._message_mapper.to_domain_list(
            dialogue_turn_request_dto.dialogue_history_messages
        )
        user_message = Message(role=DialogueRole.USER, text=dialogue_turn_request_dto.user_text)
        dialogue_session = DialogueSession(
            tutor_level=dialogue_turn_request_dto.tutor_level,
            tutor_scenario=dialogue_turn_request_dto.tutor_scenario,
            dialogue_history_messages=[*dialogue_history_messages, user_message],
        )
        tutor_text = await self._chat_completion_repository.complete_chat(
            system_prompt=self._tutor_prompt_service.build_system_prompt(
                dialogue_session.tutor_level, dialogue_session.tutor_scenario
            ),
            dialogue_messages=dialogue_session.dialogue_history_messages,
            llm_model=self._application_config.llm_model,
            llm_temperature=self._application_config.llm_temperature,
        )
        return DialogueTurnResponseDto(tutor_text=tutor_text)
