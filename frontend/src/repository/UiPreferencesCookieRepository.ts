import { type UiPreferences } from '../model/UiPreferences';
import { UiPreferencesMapper } from '../mapper/UiPreferencesMapper';
import { type CookieStorage } from './UiPreferencesCookieRepository.types';

export class UiPreferencesCookieRepository {
  private readonly cookieStorage: CookieStorage;
  private readonly uiPreferencesMapper: UiPreferencesMapper;
  private readonly tutorLevelCookieKey = 'speaker.tutor-level';
  private readonly tutorScenarioCookieKey = 'speaker.tutor-scenario';
  private readonly tutorCorrectionModeCookieKey = 'speaker.tutor-correction-mode';
  private readonly isMutedCookieKey = 'speaker.is-muted';
  private readonly cookieMaxAgeSeconds = 31536000;

  constructor(cookieStorage: CookieStorage) {
    this.cookieStorage = cookieStorage;
    this.uiPreferencesMapper = new UiPreferencesMapper();
  }

  loadUiPreferences(): UiPreferences {
    return {
      tutorLevel: this.uiPreferencesMapper.parseTutorLevel(
        this.cookieStorage.getItem(this.tutorLevelCookieKey),
      ),
      tutorScenario: this.uiPreferencesMapper.parseTutorScenario(
        this.cookieStorage.getItem(this.tutorScenarioCookieKey),
      ),
      tutorCorrectionMode: this.uiPreferencesMapper.parseTutorCorrectionMode(
        this.cookieStorage.getItem(this.tutorCorrectionModeCookieKey),
      ),
      isMuted: this.uiPreferencesMapper.parseIsMuted(
        this.cookieStorage.getItem(this.isMutedCookieKey),
      ),
    };
  }

  saveUiPreferences(uiPreferences: UiPreferences): void {
    this.saveEnumCookie(this.tutorLevelCookieKey, uiPreferences.tutorLevel);
    this.saveEnumCookie(this.tutorScenarioCookieKey, uiPreferences.tutorScenario);
    this.saveEnumCookie(this.tutorCorrectionModeCookieKey, uiPreferences.tutorCorrectionMode);
    if (uiPreferences.isMuted === null) {
      this.cookieStorage.removeItem(this.isMutedCookieKey);
      return;
    }
    this.cookieStorage.setItem(
      this.isMutedCookieKey,
      this.uiPreferencesMapper.serializeIsMuted(uiPreferences.isMuted),
      { expires: this.buildExpirationUtcString() },
    );
  }

  private saveEnumCookie<T extends string>(cookieKey: string, enumValue: T | null): void {
    if (enumValue === null) {
      this.cookieStorage.removeItem(cookieKey);
      return;
    }
    this.cookieStorage.setItem(cookieKey, enumValue, {
      expires: this.buildExpirationUtcString(),
    });
  }

  private buildExpirationUtcString(): string {
    const expirationDate = new Date();
    expirationDate.setSeconds(expirationDate.getSeconds() + this.cookieMaxAgeSeconds);
    return expirationDate.toUTCString();
  }
}
