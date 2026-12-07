import { beforeEach, describe, expect, it } from 'vitest';

import { TutorCorrectionMode } from '../model/TutorCorrectionMode';
import { TutorLevel } from '../model/TutorLevel';
import { TutorScenario } from '../model/TutorScenario';
import {
  UiPreferencesCookieRepository,
  type CookieOptions,
  type CookieStorage,
} from './UiPreferencesCookieRepository';

class InMemoryCookieStorageStub implements CookieStorage {
  private storedCookies = new Map<string, string>();

  getItem(cookieName: string): string | null {
    return this.storedCookies.get(cookieName) ?? null;
  }

  setItem(cookieName: string, cookieValue: string, cookieAttributes?: CookieOptions): void {
    this.storedCookies.set(cookieName, cookieValue);
    this.lastCookieAttributes = cookieAttributes ?? null;
  }

  removeItem(cookieName: string): void {
    this.storedCookies.delete(cookieName);
  }

  lastCookieAttributes: CookieOptions | null = null;
}

describe('UiPreferencesCookieRepository', () => {
  let cookieStorage: InMemoryCookieStorageStub;
  let uiPreferencesCookieRepository: UiPreferencesCookieRepository;

  beforeEach(() => {
    cookieStorage = new InMemoryCookieStorageStub();
    uiPreferencesCookieRepository = new UiPreferencesCookieRepository(cookieStorage);
  });

  it('returns null preferences when the cookie is missing', () => {
    expect(uiPreferencesCookieRepository.loadUiPreferences()).toBeNull();
  });

  it('saves preferences into the cookie and loads them back', () => {
    uiPreferencesCookieRepository.saveUiPreferences({
      tutorLevel: TutorLevel.INTERMEDIATE,
      tutorScenario: TutorScenario.SMALL_TALK,
      tutorCorrectionMode: TutorCorrectionMode.STRICT,
      isMuted: true,
    });
    const uiPreferences = uiPreferencesCookieRepository.loadUiPreferences();
    expect(uiPreferences).toEqual({
      tutorLevel: TutorLevel.INTERMEDIATE,
      tutorScenario: TutorScenario.SMALL_TALK,
      tutorCorrectionMode: TutorCorrectionMode.STRICT,
      isMuted: true,
    });
    expect(cookieStorage.lastCookieAttributes?.expires).toContain('GMT');
  });

  it('removes the cookie when every preference is null', () => {
    uiPreferencesCookieRepository.saveUiPreferences({
      tutorLevel: TutorLevel.INTERMEDIATE,
      tutorScenario: null,
      tutorCorrectionMode: null,
      isMuted: null,
    });
    uiPreferencesCookieRepository.saveUiPreferences({
      tutorLevel: null,
      tutorScenario: null,
      tutorCorrectionMode: null,
      isMuted: null,
    });
    expect(cookieStorage.getItem('speaker.ui-preferences')).toBeNull();
  });

  it('treats a cookie with unknown values as null-valued preferences', () => {
    cookieStorage.setItem('speaker.ui-preferences', 'tutor_level=fluent', {
      expires: 'Thu, 01 Jan 2027 00:00:00 GMT',
    });
    expect(uiPreferencesCookieRepository.loadUiPreferences()).toEqual({
      tutorLevel: null,
      tutorScenario: null,
      tutorCorrectionMode: null,
      isMuted: null,
    });
  });
});
