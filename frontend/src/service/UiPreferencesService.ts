import { type UiPreferences } from '../model/UiPreferences';

export interface UiPreferencesStore {
  loadUiPreferences(): UiPreferences;
  saveUiPreferences(uiPreferences: UiPreferences): void;
}

export class UiPreferencesService {
  private readonly uiPreferencesStore: UiPreferencesStore;

  constructor(uiPreferencesStore: UiPreferencesStore) {
    this.uiPreferencesStore = uiPreferencesStore;
  }

  restoreUiPreferences(): UiPreferences {
    return this.uiPreferencesStore.loadUiPreferences();
  }

  persistUiPreferences(uiPreferences: UiPreferences): void {
    this.uiPreferencesStore.saveUiPreferences(uiPreferences);
  }
}
