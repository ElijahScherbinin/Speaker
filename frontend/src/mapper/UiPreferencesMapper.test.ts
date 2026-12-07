import { describe, expect, it } from 'vitest';

import { UiPreferencesMapper } from './UiPreferencesMapper';
import { TutorCorrectionMode } from '../model/TutorCorrectionMode';
import { TutorLevel } from '../model/TutorLevel';
import { TutorScenario } from '../model/TutorScenario';

describe('UiPreferencesMapper', () => {
  const uiPreferencesMapper = new UiPreferencesMapper();

  it('parses every allowed tutor level', () => {
    expect(uiPreferencesMapper.parseTutorLevel('pre_beginner')).toBe(TutorLevel.PRE_BEGINNER);
    expect(uiPreferencesMapper.parseTutorLevel('beginner')).toBe(TutorLevel.BEGINNER);
    expect(uiPreferencesMapper.parseTutorLevel('intermediate')).toBe(TutorLevel.INTERMEDIATE);
    expect(uiPreferencesMapper.parseTutorLevel('advanced')).toBe(TutorLevel.ADVANCED);
  });

  it('parses every allowed tutor scenario', () => {
    expect(uiPreferencesMapper.parseTutorScenario('free_talk')).toBe(TutorScenario.FREE_TALK);
    expect(uiPreferencesMapper.parseTutorScenario('small_talk')).toBe(TutorScenario.SMALL_TALK);
    expect(uiPreferencesMapper.parseTutorScenario('job_interview')).toBe(
      TutorScenario.JOB_INTERVIEW,
    );
  });

  it('parses every allowed tutor correction mode', () => {
    expect(uiPreferencesMapper.parseTutorCorrectionMode('gentle')).toBe(TutorCorrectionMode.GENTLE);
    expect(uiPreferencesMapper.parseTutorCorrectionMode('strict')).toBe(TutorCorrectionMode.STRICT);
  });

  it('returns null for unknown enum values', () => {
    expect(uiPreferencesMapper.parseTutorLevel('fluent')).toBeNull();
    expect(uiPreferencesMapper.parseTutorScenario('dating')).toBeNull();
    expect(uiPreferencesMapper.parseTutorCorrectionMode('silent')).toBeNull();
  });

  it('returns null for missing stored values', () => {
    expect(uiPreferencesMapper.parseTutorLevel(null)).toBeNull();
    expect(uiPreferencesMapper.parseTutorScenario(null)).toBeNull();
    expect(uiPreferencesMapper.parseTutorCorrectionMode(null)).toBeNull();
    expect(uiPreferencesMapper.parseIsMuted(null)).toBeNull();
  });

  it('parses the muted flag from its textual representation', () => {
    expect(uiPreferencesMapper.parseIsMuted('true')).toBe(true);
    expect(uiPreferencesMapper.parseIsMuted('false')).toBe(false);
  });

  it('returns null for an unknown muted flag representation', () => {
    expect(uiPreferencesMapper.parseIsMuted('maybe')).toBeNull();
  });

  it('serializes the muted flag into its textual representation', () => {
    expect(uiPreferencesMapper.serializeIsMuted(true)).toBe('true');
    expect(uiPreferencesMapper.serializeIsMuted(false)).toBe('false');
  });
});
