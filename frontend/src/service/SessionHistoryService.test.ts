import { describe, expect, it } from 'vitest';

import { type StoredDialogueSessionDto } from '../dto/SessionHistoryDtos';
import { DialogueRole } from '../model/DialogueRole';
import { TutorLevel } from '../model/TutorLevel';
import { TutorScenario } from '../model/TutorScenario';
import { type DialogueSession } from '../model/DialogueSession';
import { SessionHistoryService, type SessionStorage } from './SessionHistoryService';

class InMemorySessionStorageStub implements SessionStorage {
  storedSessions: StoredDialogueSessionDto[] = [];

  async loadSessionHistory(): Promise<StoredDialogueSessionDto[]> {
    return [...this.storedSessions];
  }

  async saveSessionIntoHistory(storedDialogueSessionDto: StoredDialogueSessionDto): Promise<void> {
    this.storedSessions = this.storedSessions.filter(
      (storedSession) => storedSession.session_id !== storedDialogueSessionDto.session_id,
    );
    this.storedSessions.unshift(storedDialogueSessionDto);
  }

  async removeSessionFromHistory(removedSessionId: string): Promise<void> {
    this.storedSessions = this.storedSessions.filter(
      (storedSession) => storedSession.session_id !== removedSessionId,
    );
  }

  async clearSessionHistory(): Promise<void> {
    this.storedSessions = [];
  }
}

const buildStoredSessionDto = (sessionId: string): StoredDialogueSessionDto => ({
  session_id: sessionId,
  started_at_iso: '2026-12-06T10:00:00.000Z',
  tutor_level: 'beginner',
  tutor_scenario: 'free_talk',
  messages: [{ role: DialogueRole.USER, text: 'Hello' }],
  corrections: [],
});

describe('SessionHistoryService', () => {
  it('collects sessions mapped to domain and drops invalid ones', async () => {
    const sessionStorage = new InMemorySessionStorageStub();
    sessionStorage.storedSessions = [
      buildStoredSessionDto('session-1'),
      {
        ...buildStoredSessionDto('session-2'),
        tutor_level: 'not-a-level',
      },
    ];
    const sessionHistoryService = new SessionHistoryService(sessionStorage);

    const dialogueSessions = await sessionHistoryService.collectSessionHistory();

    expect(dialogueSessions.map((dialogueSession) => dialogueSession.sessionId)).toEqual([
      'session-1',
    ]);
    expect(dialogueSessions[0]?.tutorLevel).toBe(TutorLevel.BEGINNER);
    expect(dialogueSessions[0]?.tutorScenario).toBe(TutorScenario.FREE_TALK);
  });

  it('persists a domain session as stored dto', async () => {
    const sessionStorage = new InMemorySessionStorageStub();
    const sessionHistoryService = new SessionHistoryService(sessionStorage);
    const dialogueSession: DialogueSession = {
      sessionId: 'session-9',
      startedAtIso: '2026-12-06T12:00:00.000Z',
      tutorLevel: TutorLevel.INTERMEDIATE,
      tutorScenario: TutorScenario.JOB_INTERVIEW,
      messages: [{ role: DialogueRole.TUTOR, text: 'Tell me about yourself' }],
      corrections: [],
    };

    await sessionHistoryService.persistSession(dialogueSession);

    expect(sessionStorage.storedSessions).toHaveLength(1);
    expect(sessionStorage.storedSessions[0]?.session_id).toBe('session-9');
    expect(sessionStorage.storedSessions[0]?.tutor_level).toBe('intermediate');
    expect(sessionStorage.storedSessions[0]?.tutor_scenario).toBe('job_interview');
  });

  it('migrates local storage sessions into the remote storage', async () => {
    const sessionStorage = new InMemorySessionStorageStub();
    const sessionHistoryService = new SessionHistoryService(sessionStorage);
    const localSessions = [buildStoredSessionDto('local-1'), buildStoredSessionDto('local-2')];

    await sessionHistoryService.migrateLocalStorageSessions(localSessions);

    expect(sessionStorage.storedSessions.map((storedSession) => storedSession.session_id)).toEqual([
      'local-2',
      'local-1',
    ]);
  });

  it('discards a session by id', async () => {
    const sessionStorage = new InMemorySessionStorageStub();
    const sessionHistoryService = new SessionHistoryService(sessionStorage);
    await sessionHistoryService.migrateLocalStorageSessions([buildStoredSessionDto('local-1')]);

    await sessionHistoryService.discardSession('local-1');

    expect(sessionStorage.storedSessions).toHaveLength(0);
  });
});
