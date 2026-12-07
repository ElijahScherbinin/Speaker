import { type UiPreferences } from '../model/UiPreferences';

export interface UiPreferencesStore {
  loadUiPreferences(): UiPreferences | null;
  saveUiPreferences(uiPreferences: UiPreferences): void;
}

const emptyUiPreferences: UiPreferences = {
  tutorLevel: null,
  tutorScenario: null,
  tutorCorrectionMode: null,
  isMuted: null,
};

export class UiPreferencesService {
  private readonly uiPreferencesStore: UiPreferencesStore;

  constructor(uiPreferencesStore: UiPreferencesStore) {
    this.uiPreferencesStore = uiPreferencesStore;
  }

  restoreUiPreferences(): UiPreferences {
    return this.uiPreferencesStore.loadUiPreferences() ?? { ...emptyUiPreferences };
  }

  persistUiPreferences(uiPreferences: UiPreferences): void {
    this.uiPreferencesStore.saveUiPreferences(uiPreferences);
  }
}
