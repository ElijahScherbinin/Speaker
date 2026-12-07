import { type UiPreferences } from '../model/UiPreferences';
import { UiPreferencesMapper } from '../mapper/UiPreferencesMapper';

export interface CookieOptions {
  expires?: string;
}

export interface CookieStorage {
  getItem(cookieName: string): string | null;
  setItem(cookieName: string, cookieValue: string, cookieAttributes?: CookieOptions): void;
  removeItem(cookieName: string): void;
}

export class UiPreferencesCookieRepository {
  private readonly cookieStorage: CookieStorage;
  private readonly uiPreferencesMapper: UiPreferencesMapper;
  private readonly uiPreferencesCookieKey = 'speaker.ui-preferences';
  private readonly cookieMaxAgeSeconds = 31536000;

  constructor(cookieStorage: CookieStorage) {
    this.cookieStorage = cookieStorage;
    this.uiPreferencesMapper = new UiPreferencesMapper();
  }

  loadUiPreferences(): UiPreferences | null {
    const storedPreferences = this.cookieStorage.getItem(this.uiPreferencesCookieKey);
    if (storedPreferences === null) {
      return null;
    }
    return this.uiPreferencesMapper.toDomain(storedPreferences);
  }

  saveUiPreferences(uiPreferences: UiPreferences): void {
    const storedPreferences = this.uiPreferencesMapper.toStoredDto(uiPreferences);
    if (storedPreferences.length === 0) {
      this.cookieStorage.removeItem(this.uiPreferencesCookieKey);
      return;
    }
    this.cookieStorage.setItem(this.uiPreferencesCookieKey, storedPreferences, {
      expires: this.buildExpirationUtcString(),
    });
  }

  private buildExpirationUtcString(): string {
    const expirationDate = new Date();
    expirationDate.setSeconds(expirationDate.getSeconds() + this.cookieMaxAgeSeconds);
    return expirationDate.toUTCString();
  }
}
