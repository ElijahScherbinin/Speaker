import { type Correction } from '../model/Correction';
import { DialogueRole } from '../model/DialogueRole';
import { type DialogueSession } from '../model/DialogueSession';
import { type Message } from '../model/Message';
import { TutorLevel } from '../model/TutorLevel';
import { TutorScenario } from '../model/TutorScenario';

export class SessionManagerService {
  private currentDialogueSession: DialogueSession;

  constructor() {
    this.currentDialogueSession = this.buildEmptyDialogueSession();
  }

  get currentSession(): DialogueSession {
    return this.currentDialogueSession;
  }

  startNewSession(tutorLevel: TutorLevel, tutorScenario: TutorScenario): DialogueSession {
    this.currentDialogueSession = {
      ...this.buildEmptyDialogueSession(),
      tutorLevel: tutorLevel,
      tutorScenario: tutorScenario,
    };
    return this.currentDialogueSession;
  }

  restoreSession(restoredDialogueSession: DialogueSession): void {
    this.currentDialogueSession = restoredDialogueSession;
  }

  appendMessage(message: Message): void {
    this.currentDialogueSession = {
      ...this.currentDialogueSession,
      messages: [...this.currentDialogueSession.messages, message],
    };
  }

  updateLastMessageText(messageText: string): void {
    const dialogueMessages = [...this.currentDialogueSession.messages];
    const lastMessage = dialogueMessages.at(-1);
    if (lastMessage === undefined) {
      return;
    }
    dialogueMessages[dialogueMessages.length - 1] = { ...lastMessage, text: messageText };
    this.currentDialogueSession = {
      ...this.currentDialogueSession,
      messages: dialogueMessages,
    };
  }

  appendCorrections(corrections: readonly Correction[]): void {
    this.currentDialogueSession = {
      ...this.currentDialogueSession,
      corrections: [...this.currentDialogueSession.corrections, ...corrections],
    };
  }

  truncateSessionToMessageCount(keptMessageCount: number): Correction[] {
    const dialogueMessages = this.currentDialogueSession.messages;
    const safeKeptMessageCount = Math.max(0, Math.min(keptMessageCount, dialogueMessages.length));
    const keptMessages = dialogueMessages.slice(0, safeKeptMessageCount);
    const removedUserMessageCount = dialogueMessages
      .slice(safeKeptMessageCount)
      .filter((removedMessage) => removedMessage.role === DialogueRole.USER).length;
    const keptCorrectionCount = Math.max(
      0,
      this.currentDialogueSession.corrections.length - removedUserMessageCount,
    );
    const discardedCorrections = this.currentDialogueSession.corrections.slice(keptCorrectionCount);
    this.currentDialogueSession = {
      ...this.currentDialogueSession,
      messages: keptMessages,
      corrections: this.currentDialogueSession.corrections.slice(0, keptCorrectionCount),
    };
    return discardedCorrections;
  }

  resetSession(): void {
    this.currentDialogueSession = this.buildEmptyDialogueSession();
  }

  private buildEmptyDialogueSession(): DialogueSession {
    return {
      sessionId: crypto.randomUUID(),
      startedAtIso: new Date().toISOString(),
      tutorLevel: TutorLevel.BEGINNER,
      tutorScenario: TutorScenario.FREE_TALK,
      messages: [],
      corrections: [],
    };
  }
}
