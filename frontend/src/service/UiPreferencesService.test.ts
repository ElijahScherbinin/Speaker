import { beforeEach, describe, expect, it } from 'vitest';

import { TutorCorrectionMode } from '../model/TutorCorrectionMode';
import { TutorLevel } from '../model/TutorLevel';
import { TutorScenario } from '../model/TutorScenario';
import { type UiPreferences } from '../model/UiPreferences';
import { UiPreferencesService, type UiPreferencesStore } from './UiPreferencesService';

class InMemoryUiPreferencesStoreStub implements UiPreferencesStore {
  private storedPreferences: UiPreferences = {
    tutorLevel: null,
    tutorScenario: null,
    tutorCorrectionMode: null,
    isMuted: null,
  };

  loadUiPreferences(): UiPreferences {
    return { ...this.storedPreferences };
  }

  saveUiPreferences(uiPreferences: UiPreferences): void {
    this.storedPreferences = { ...uiPreferences };
  }

  resetStoredPreferences(): void {
    this.storedPreferences = {
      tutorLevel: null,
      tutorScenario: null,
      tutorCorrectionMode: null,
      isMuted: null,
    };
  }
}

describe('UiPreferencesService', () => {
  let uiPreferencesStoreStub: InMemoryUiPreferencesStoreStub;
  let uiPreferencesService: UiPreferencesService;

  beforeEach(() => {
    uiPreferencesStoreStub = new InMemoryUiPreferencesStoreStub();
    uiPreferencesService = new UiPreferencesService(uiPreferencesStoreStub);
  });

  it('returns null-valued preferences when nothing was stored', () => {
    expect(uiPreferencesService.restoreUiPreferences()).toEqual({
      tutorLevel: null,
      tutorScenario: null,
      tutorCorrectionMode: null,
      isMuted: null,
    });
  });

  it('restores previously persisted preferences', () => {
    uiPreferencesService.persistUiPreferences({
      tutorLevel: TutorLevel.PRE_BEGINNER,
      tutorScenario: TutorScenario.FREE_TALK,
      tutorCorrectionMode: TutorCorrectionMode.GENTLE,
      isMuted: false,
    });
    expect(uiPreferencesService.restoreUiPreferences()).toEqual({
      tutorLevel: TutorLevel.PRE_BEGINNER,
      tutorScenario: TutorScenario.FREE_TALK,
      tutorCorrectionMode: TutorCorrectionMode.GENTLE,
      isMuted: false,
    });
  });

  it('returns a fresh copy instead of the internally stored instance', () => {
    uiPreferencesStoreStub.saveUiPreferences({
      tutorLevel: TutorLevel.ADVANCED,
      tutorScenario: null,
      tutorCorrectionMode: null,
      isMuted: null,
    });
    const restoredUiPreferences = uiPreferencesService.restoreUiPreferences();
    restoredUiPreferences.tutorLevel = TutorLevel.BEGINNER;
    expect(uiPreferencesService.restoreUiPreferences().tutorLevel).toBe(TutorLevel.ADVANCED);
  });

  it('clears stored preferences on reset', () => {
    uiPreferencesService.persistUiPreferences({
      tutorLevel: TutorLevel.BEGINNER,
      tutorScenario: null,
      tutorCorrectionMode: null,
      isMuted: null,
    });
    uiPreferencesStoreStub.resetStoredPreferences();
    expect(uiPreferencesService.restoreUiPreferences()).toEqual({
      tutorLevel: null,
      tutorScenario: null,
      tutorCorrectionMode: null,
      isMuted: null,
    });
  });
});
