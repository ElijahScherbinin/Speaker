from app.dto.MessageDto import MessageDto
from app.model.Message import Message


class MessageMapper:
    def to_domain(self, message_dto: MessageDto) -> Message:
        return Message(role=message_dto.role, text=message_dto.text)

    def to_domain_list(self, message_dtos: list[MessageDto]) -> list[Message]:
        return [self.to_domain(message_dto) for message_dto in message_dtos]

    def to_dto(self, message: Message) -> MessageDto:
        return MessageDto(role=message.role, text=message.text)

    def to_dto_list(self, messages: list[Message]) -> list[MessageDto]:
        return [self.to_dto(message) for message in messages]
