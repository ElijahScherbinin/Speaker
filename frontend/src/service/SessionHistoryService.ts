import { type StoredDialogueSessionDto } from '../dto/SessionHistoryDtos';
import { DialogueSessionMapper } from '../mapper/DialogueSessionMapper';
import { type DialogueSession } from '../model/DialogueSession';

export interface SessionStorage {
  loadSessionHistory(): Promise<StoredDialogueSessionDto[]>;
  saveSessionIntoHistory(storedDialogueSessionDto: StoredDialogueSessionDto): Promise<void>;
  removeSessionFromHistory(removedSessionId: string): Promise<void>;
  clearSessionHistory(): Promise<void>;
}

export class SessionHistoryService {
  private readonly sessionStorage: SessionStorage;
  private readonly dialogueSessionMapper: DialogueSessionMapper;

  constructor(sessionStorage: SessionStorage) {
    this.sessionStorage = sessionStorage;
    this.dialogueSessionMapper = new DialogueSessionMapper();
  }

  async collectSessionHistory(): Promise<DialogueSession[]> {
    const storedSessionDtos = await this.sessionStorage.loadSessionHistory();
    return storedSessionDtos
      .map((storedSessionDto) => this.dialogueSessionMapper.toDomain(storedSessionDto))
      .filter((dialogueSession): dialogueSession is DialogueSession => dialogueSession !== null);
  }

  async persistSession(dialogueSession: DialogueSession): Promise<void> {
    await this.sessionStorage.saveSessionIntoHistory(
      this.dialogueSessionMapper.toStoredDto(dialogueSession),
    );
  }

  async discardSession(deletedSessionId: string): Promise<void> {
    await this.sessionStorage.removeSessionFromHistory(deletedSessionId);
  }

  async migrateLocalStorageSessions(
    localStoredSessionDtos: readonly StoredDialogueSessionDto[],
  ): Promise<void> {
    for (const localStoredSessionDto of localStoredSessionDtos) {
      await this.sessionStorage.saveSessionIntoHistory(localStoredSessionDto);
    }
  }
}
