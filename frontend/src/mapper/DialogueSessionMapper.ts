import { fromMessageDto, toMessageDto, type MessageDto } from '../dto/DialogueDtos';
import { type StoredCorrectionDto, type StoredDialogueSessionDto } from '../dto/SessionHistoryDtos';
import { CorrectionCategory } from '../model/CorrectionCategory';
import { type Correction } from '../model/Correction';
import { type DialogueSession } from '../model/DialogueSession';
import { TutorLevel } from '../model/TutorLevel';
import { TutorScenario } from '../model/TutorScenario';

export class DialogueSessionMapper {
  toStoredDto(dialogueSession: DialogueSession): StoredDialogueSessionDto {
    return {
      session_id: dialogueSession.sessionId,
      started_at_iso: dialogueSession.startedAtIso,
      tutor_level: dialogueSession.tutorLevel,
      tutor_scenario: dialogueSession.tutorScenario,
      messages: dialogueSession.messages.map((message) => toMessageDto(message)),
      corrections: dialogueSession.corrections.map((correction) =>
        this.toStoredCorrectionDto(correction),
      ),
    };
  }

  toDomain(storedDialogueSessionDto: StoredDialogueSessionDto): DialogueSession | null {
    const sessionId = storedDialogueSessionDto.session_id;
    const startedAtIso = storedDialogueSessionDto.started_at_iso;
    const tutorLevel = this.parseTutorLevel(storedDialogueSessionDto.tutor_level);
    const tutorScenario = this.parseTutorScenario(storedDialogueSessionDto.tutor_scenario);
    if (
      typeof sessionId !== 'string' ||
      typeof startedAtIso !== 'string' ||
      tutorLevel === null ||
      tutorScenario === null
    ) {
      return null;
    }
    return {
      sessionId: sessionId,
      startedAtIso: startedAtIso,
      tutorLevel: tutorLevel,
      tutorScenario: tutorScenario,
      messages: storedDialogueSessionDto.messages.map((messageDto: MessageDto) =>
        fromMessageDto(messageDto),
      ),
      corrections: storedDialogueSessionDto.corrections
        .map((storedCorrectionDto) => this.toCorrectionDomain(storedCorrectionDto))
        .filter((correction): correction is Correction => correction !== null),
    };
  }

  private toStoredCorrectionDto(correction: Correction): StoredCorrectionDto {
    return {
      original_fragment: correction.originalFragment,
      corrected_text: correction.correctedText,
      explanation_text: correction.explanationText,
      correction_category: correction.correctionCategory,
    };
  }

  private toCorrectionDomain(storedCorrectionDto: StoredCorrectionDto): Correction | null {
    if (
      typeof storedCorrectionDto.original_fragment !== 'string' ||
      typeof storedCorrectionDto.corrected_text !== 'string' ||
      typeof storedCorrectionDto.explanation_text !== 'string'
    ) {
      return null;
    }
    return {
      originalFragment: storedCorrectionDto.original_fragment,
      correctedText: storedCorrectionDto.corrected_text,
      explanationText: storedCorrectionDto.explanation_text,
      correctionCategory: this.parseCorrectionCategory(storedCorrectionDto.correction_category),
    };
  }

  private parseTutorLevel(tutorLevel: string): TutorLevel | null {
    return Object.values(TutorLevel).includes(tutorLevel as TutorLevel)
      ? (tutorLevel as TutorLevel)
      : null;
  }

  private parseTutorScenario(tutorScenario: string): TutorScenario | null {
    return Object.values(TutorScenario).includes(tutorScenario as TutorScenario)
      ? (tutorScenario as TutorScenario)
      : null;
  }

  private parseCorrectionCategory(correctionCategory: string): CorrectionCategory {
    return Object.values(CorrectionCategory).includes(correctionCategory as CorrectionCategory)
      ? (correctionCategory as CorrectionCategory)
      : CorrectionCategory.GRAMMAR;
  }
}
