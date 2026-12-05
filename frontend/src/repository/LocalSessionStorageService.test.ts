import { beforeEach, describe, expect, it } from 'vitest';

import { type MessageDto } from '../dto/DialogueDtos';
import { type StoredDialogueSessionDto } from '../dto/SessionHistoryDtos';
import { DialogueRole } from '../model/DialogueRole';
import { LocalSessionStorageService } from './LocalSessionStorageService';

class InMemoryStorageStub implements Storage {
  private storedEntries = new Map<string, string>();

  get length(): number {
    return this.storedEntries.size;
  }

  getItem(key: string): string | null {
    return this.storedEntries.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.storedEntries.set(key, value);
  }

  removeItem(key: string): void {
    this.storedEntries.delete(key);
  }

  clear(): void {
    this.storedEntries.clear();
  }

  key(storageKeyIndex: number): string | null {
    return Array.from(this.storedEntries.keys())[storageKeyIndex] ?? null;
  }
}

const buildStoredSessionDto = (sessionId: string): StoredDialogueSessionDto => ({
  session_id: sessionId,
  started_at_iso: '2026-12-05T10:00:00.000Z',
  tutor_level: 'beginner',
  tutor_scenario: 'free_talk',
  messages: [{ role: DialogueRole.USER, text: 'Hello' } satisfies MessageDto],
  corrections: [],
});

describe('LocalSessionStorageService', () => {
  let localSessionStorageService: LocalSessionStorageService;

  beforeEach(() => {
    localSessionStorageService = new LocalSessionStorageService(new InMemoryStorageStub());
  });

  it('returns an empty history when nothing was stored', () => {
    expect(localSessionStorageService.loadSessionHistory()).toEqual([]);
  });

  it('saves a session and loads it back', () => {
    const storedSessionDto = buildStoredSessionDto('session-1');
    localSessionStorageService.saveSessionIntoHistory(storedSessionDto);
    expect(localSessionStorageService.loadSessionHistory()).toEqual([storedSessionDto]);
  });

  it('replaces an earlier session with the same id', () => {
    localSessionStorageService.saveSessionIntoHistory(buildStoredSessionDto('session-1'));
    const replacedSessionDto = buildStoredSessionDto('session-1');
    localSessionStorageService.saveSessionIntoHistory(replacedSessionDto);
    const loadedHistory = localSessionStorageService.loadSessionHistory();
    expect(loadedHistory).toHaveLength(1);
    expect(loadedHistory[0]?.session_id).toBe('session-1');
  });

  it('keeps the most recent session first and caps the stored list', () => {
    for (let sessionIndex = 0; sessionIndex < 25; sessionIndex += 1) {
      localSessionStorageService.saveSessionIntoHistory(
        buildStoredSessionDto(`session-${sessionIndex}`),
      );
    }
    const loadedHistory = localSessionStorageService.loadSessionHistory();
    expect(loadedHistory).toHaveLength(20);
    expect(loadedHistory[0]?.session_id).toBe('session-24');
    expect(loadedHistory[19]?.session_id).toBe('session-5');
  });

  it('clears the stored history', () => {
    localSessionStorageService.saveSessionIntoHistory(buildStoredSessionDto('session-1'));
    localSessionStorageService.clearSessionHistory();
    expect(localSessionStorageService.loadSessionHistory()).toEqual([]);
  });

  it('removes a single session from the history', () => {
    localSessionStorageService.saveSessionIntoHistory(buildStoredSessionDto('session-1'));
    localSessionStorageService.saveSessionIntoHistory(buildStoredSessionDto('session-2'));
    localSessionStorageService.removeSessionFromHistory('session-1');
    const loadedHistory = localSessionStorageService.loadSessionHistory();
    expect(loadedHistory).toHaveLength(1);
    expect(loadedHistory[0]?.session_id).toBe('session-2');
  });

  it('keeps the history intact when removing an unknown session id', () => {
    localSessionStorageService.saveSessionIntoHistory(buildStoredSessionDto('session-1'));
    localSessionStorageService.removeSessionFromHistory('unknown-session');
    expect(localSessionStorageService.loadSessionHistory()).toHaveLength(1);
  });
});
