import { type MessageDto } from './DialogueDtos';

export interface StoredCorrectionDto {
  original_fragment: string;
  corrected_text: string;
  explanation_text: string;
  correction_category: string;
}

export interface StoredDialogueSessionDto {
  session_id: string;
  started_at_iso: string;
  tutor_level: string;
  tutor_scenario: string;
  messages: MessageDto[];
  corrections: StoredCorrectionDto[];
}
