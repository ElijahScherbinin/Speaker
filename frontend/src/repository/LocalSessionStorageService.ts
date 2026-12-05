import { type StoredDialogueSessionDto } from '../dto/SessionHistoryDtos';

export class LocalSessionStorageService {
  private readonly localStorage: Storage;
  private readonly sessionStorageListKey = 'speaker.session-history';
  private readonly storedSessionLimit = 20;

  constructor(localStorage: Storage) {
    this.localStorage = localStorage;
  }

  loadSessionHistory(): StoredDialogueSessionDto[] {
    const storedHistoryJson = this.localStorage.getItem(this.sessionStorageListKey);
    if (storedHistoryJson === null) {
      return [];
    }
    const parsedHistory: unknown = JSON.parse(storedHistoryJson);
    return Array.isArray(parsedHistory) ? (parsedHistory as StoredDialogueSessionDto[]) : [];
  }

  saveSessionIntoHistory(storedDialogueSessionDto: StoredDialogueSessionDto): void {
    const sessionHistory = this.loadSessionHistory().filter(
      (storedSession) => storedSession.session_id !== storedDialogueSessionDto.session_id,
    );
    sessionHistory.unshift(storedDialogueSessionDto);
    const trimmedSessionHistory = sessionHistory.slice(0, this.storedSessionLimit);
    this.localStorage.setItem(this.sessionStorageListKey, JSON.stringify(trimmedSessionHistory));
  }

  removeSessionFromHistory(removedSessionId: string): void {
    const sessionHistory = this.loadSessionHistory().filter(
      (storedSession) => storedSession.session_id !== removedSessionId,
    );
    this.localStorage.setItem(this.sessionStorageListKey, JSON.stringify(sessionHistory));
  }

  clearSessionHistory(): void {
    this.localStorage.removeItem(this.sessionStorageListKey);
  }
}
