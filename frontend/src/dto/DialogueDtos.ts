import { DialogueRole } from '../model/DialogueRole';
import { type Message } from '../model/Message';

export interface MessageDto {
  role: DialogueRole;
  text: string;
}

export interface TranscriptionResponseDto {
  transcribed_text: string;
  detected_language: string | null;
}

export interface DialogueTurnRequestDto {
  dialogue_history_messages: MessageDto[];
  user_text: string;
  tutor_level: string;
  tutor_scenario: string;
  tutor_correction_mode: string;
}

export interface DialogueTurnResponseDto {
  tutor_text: string;
}

export interface SpeechSynthesisRequestDto {
  text: string;
}

export function toMessageDto(message: Message): MessageDto {
  return { role: message.role, text: message.text };
}

export function fromMessageDto(messageDto: MessageDto): Message {
  return {
    role: messageDto.role === DialogueRole.TUTOR ? DialogueRole.TUTOR : DialogueRole.USER,
    text: messageDto.text,
  };
}
