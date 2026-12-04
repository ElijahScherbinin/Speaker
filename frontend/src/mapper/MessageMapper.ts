import { fromMessageDto, toMessageDto, type MessageDto } from '../dto/DialogueDtos';
import { type Message } from '../model/Message';

export class MessageMapper {
  toDtoList(messages: readonly Message[]): MessageDto[] {
    return messages.map((message) => toMessageDto(message));
  }

  fromDtoList(messageDtos: readonly MessageDto[]): Message[] {
    return messageDtos.map((messageDto) => fromMessageDto(messageDto));
  }
}
