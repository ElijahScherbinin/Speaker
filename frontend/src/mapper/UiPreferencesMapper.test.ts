import { describe, expect, it } from 'vitest';

import { UiPreferencesMapper } from './UiPreferencesMapper';
import { TutorCorrectionMode } from '../model/TutorCorrectionMode';
import { TutorLevel } from '../model/TutorLevel';
import { TutorScenario } from '../model/TutorScenario';
import { type UiPreferences } from '../model/UiPreferences';

const buildFullUiPreferences = (): UiPreferences => ({
  tutorLevel: TutorLevel.ADVANCED,
  tutorScenario: TutorScenario.JOB_INTERVIEW,
  tutorCorrectionMode: TutorCorrectionMode.STRICT,
  isMuted: true,
});

describe('UiPreferencesMapper', () => {
  const uiPreferencesMapper = new UiPreferencesMapper();

  it('serializes all non-null preferences into a cookie payload', () => {
    const storedPreferences = uiPreferencesMapper.toStoredDto(buildFullUiPreferences());
    expect(storedPreferences).toBe(
      'tutor_level=advanced;tutor_scenario=job_interview;tutor_correction_mode=strict;is_muted=true',
    );
  });

  it('omits null preferences from the cookie payload', () => {
    const storedPreferences = uiPreferencesMapper.toStoredDto({
      tutorLevel: null,
      tutorScenario: TutorScenario.SMALL_TALK,
      tutorCorrectionMode: null,
      isMuted: null,
    });
    expect(storedPreferences).toBe('tutor_scenario=small_talk');
  });

  it('returns an empty payload when every preference is null', () => {
    const storedPreferences = uiPreferencesMapper.toStoredDto({
      tutorLevel: null,
      tutorScenario: null,
      tutorCorrectionMode: null,
      isMuted: null,
    });
    expect(storedPreferences).toBe('');
  });

  it('parses a full cookie payload back into preferences', () => {
    const uiPreferences = uiPreferencesMapper.toDomain(
      'tutor_level=advanced;tutor_scenario=job_interview;tutor_correction_mode=strict;is_muted=true',
    );
    expect(uiPreferences).toEqual(buildFullUiPreferences());
  });

  it('parses a payload with only some preferences present', () => {
    const uiPreferences = uiPreferencesMapper.toDomain(
      'tutor_correction_mode=gentle;is_muted=false',
    );
    expect(uiPreferences).toEqual({
      tutorLevel: null,
      tutorScenario: null,
      tutorCorrectionMode: TutorCorrectionMode.GENTLE,
      isMuted: false,
    });
  });

  it('returns nulls when the payload is empty', () => {
    const uiPreferences = uiPreferencesMapper.toDomain('');
    expect(uiPreferences).toEqual({
      tutorLevel: null,
      tutorScenario: null,
      tutorCorrectionMode: null,
      isMuted: null,
    });
  });

  it('drops entries without an equals separator', () => {
    const uiPreferences = uiPreferencesMapper.toDomain('broken-entry;tutor_level=beginner');
    expect(uiPreferences.tutorLevel).toBe(TutorLevel.BEGINNER);
    expect(uiPreferences.tutorScenario).toBeNull();
  });

  it('round-trips preferences through serialization and parsing', () => {
    const storedPreferences = uiPreferencesMapper.toStoredDto(buildFullUiPreferences());
    expect(uiPreferencesMapper.toDomain(storedPreferences)).toEqual(buildFullUiPreferences());
  });

  it('returns null for unknown enum values', () => {
    const uiPreferences = uiPreferencesMapper.toDomain(
      'tutor_level=fluent;tutor_scenario=dating;tutor_correction_mode=silent;is_muted=maybe',
    );
    expect(uiPreferences).toEqual({
      tutorLevel: null,
      tutorScenario: null,
      tutorCorrectionMode: null,
      isMuted: null,
    });
  });
});
