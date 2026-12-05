import { describe, expect, it } from 'vitest';

import { CorrectionCategory } from '../model/CorrectionCategory';
import { DialogueRole } from '../model/DialogueRole';
import { TutorLevel } from '../model/TutorLevel';
import { TutorScenario } from '../model/TutorScenario';
import { type Message } from '../model/Message';
import { type Correction } from '../model/Correction';
import { SessionManagerService } from './SessionManagerService';

const buildMessage = (role: DialogueRole, text: string): Message => ({ role, text });

const buildCorrection = (fragment: string): Correction => ({
  originalFragment: fragment,
  correctedText: 'fixed',
  explanationText: 'explanation',
  correctionCategory: CorrectionCategory.GRAMMAR,
});

describe('SessionManagerService.truncateSessionToMessageCount', () => {
  it('keeps only the requested number of messages', () => {
    const sessionManagerService = new SessionManagerService();
    sessionManagerService.startNewSession(TutorLevel.BEGINNER, TutorScenario.FREE_TALK);
    sessionManagerService.appendMessage(buildMessage(DialogueRole.USER, 'one'));
    sessionManagerService.appendMessage(buildMessage(DialogueRole.TUTOR, 'two'));
    sessionManagerService.appendMessage(buildMessage(DialogueRole.USER, 'three'));

    sessionManagerService.truncateSessionToMessageCount(1);

    expect(sessionManagerService.currentSession.messages.map((message) => message.text)).toEqual([
      'one',
    ]);
  });

  it('discards corrections bound to removed user messages', () => {
    const sessionManagerService = new SessionManagerService();
    sessionManagerService.startNewSession(TutorLevel.BEGINNER, TutorScenario.FREE_TALK);
    sessionManagerService.appendMessage(buildMessage(DialogueRole.USER, 'one'));
    sessionManagerService.appendCorrections([buildCorrection('a'), buildCorrection('b')]);
    sessionManagerService.appendMessage(buildMessage(DialogueRole.TUTOR, 'two'));
    sessionManagerService.appendMessage(buildMessage(DialogueRole.USER, 'three'));
    sessionManagerService.appendCorrections([buildCorrection('c')]);

    sessionManagerService.truncateSessionToMessageCount(2);

    expect(
      sessionManagerService.currentSession.corrections.map(
        (correction) => correction.originalFragment,
      ),
    ).toEqual(['a', 'b']);
  });

  it('returns the discarded corrections', () => {
    const sessionManagerService = new SessionManagerService();
    sessionManagerService.startNewSession(TutorLevel.BEGINNER, TutorScenario.FREE_TALK);
    sessionManagerService.appendMessage(buildMessage(DialogueRole.USER, 'one'));
    sessionManagerService.appendCorrections([buildCorrection('a')]);
    sessionManagerService.appendMessage(buildMessage(DialogueRole.TUTOR, 'two'));
    sessionManagerService.appendMessage(buildMessage(DialogueRole.USER, 'three'));
    sessionManagerService.appendCorrections([buildCorrection('c')]);

    const discardedCorrections = sessionManagerService.truncateSessionToMessageCount(1);

    expect(discardedCorrections.map((correction) => correction.originalFragment)).toEqual(['c']);
  });

  it('clamps out of range counts', () => {
    const sessionManagerService = new SessionManagerService();
    sessionManagerService.startNewSession(TutorLevel.BEGINNER, TutorScenario.FREE_TALK);
    sessionManagerService.appendMessage(buildMessage(DialogueRole.USER, 'one'));

    sessionManagerService.truncateSessionToMessageCount(99);
    expect(sessionManagerService.currentSession.messages).toHaveLength(1);

    sessionManagerService.truncateSessionToMessageCount(-5);
    expect(sessionManagerService.currentSession.messages).toHaveLength(0);
  });
});
