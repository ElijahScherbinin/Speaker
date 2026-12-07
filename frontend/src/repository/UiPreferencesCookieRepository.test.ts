import { beforeEach, describe, expect, it } from 'vitest';

import { TutorCorrectionMode } from '../model/TutorCorrectionMode';
import { TutorLevel } from '../model/TutorLevel';
import { TutorScenario } from '../model/TutorScenario';
import { UiPreferencesCookieRepository } from './UiPreferencesCookieRepository';
import { type CookieOptions, type CookieStorage } from './UiPreferencesCookieRepository.types';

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

  it('loads preferences filled with nulls when no cookies exist', () => {
    expect(uiPreferencesCookieRepository.loadUiPreferences()).toEqual({
      tutorLevel: null,
      tutorScenario: null,
      tutorCorrectionMode: null,
      isMuted: null,
    });
  });

  it('stores each preference in its own cookie and loads them back', () => {
    uiPreferencesCookieRepository.saveUiPreferences({
      tutorLevel: TutorLevel.ADVANCED,
      tutorScenario: TutorScenario.JOB_INTERVIEW,
      tutorCorrectionMode: TutorCorrectionMode.STRICT,
      isMuted: true,
    });
    expect(cookieStorage.getItem('speaker.tutor-level')).toBe('advanced');
    expect(cookieStorage.getItem('speaker.tutor-scenario')).toBe('job_interview');
    expect(cookieStorage.getItem('speaker.tutor-correction-mode')).toBe('strict');
    expect(cookieStorage.getItem('speaker.is-muted')).toBe('true');
    expect(uiPreferencesCookieRepository.loadUiPreferences()).toEqual({
      tutorLevel: TutorLevel.ADVANCED,
      tutorScenario: TutorScenario.JOB_INTERVIEW,
      tutorCorrectionMode: TutorCorrectionMode.STRICT,
      isMuted: true,
    });
    expect(cookieStorage.lastCookieAttributes?.expires).toContain('GMT');
  });

  it('removes only the cookies whose preferences are null', () => {
    uiPreferencesCookieRepository.saveUiPreferences({
      tutorLevel: TutorLevel.INTERMEDIATE,
      tutorScenario: TutorScenario.SMALL_TALK,
      tutorCorrectionMode: TutorCorrectionMode.GENTLE,
      isMuted: false,
    });
    uiPreferencesCookieRepository.saveUiPreferences({
      tutorLevel: null,
      tutorScenario: TutorScenario.SMALL_TALK,
      tutorCorrectionMode: null,
      isMuted: null,
    });
    expect(cookieStorage.getItem('speaker.tutor-level')).toBeNull();
    expect(cookieStorage.getItem('speaker.tutor-scenario')).toBe('small_talk');
    expect(cookieStorage.getItem('speaker.tutor-correction-mode')).toBeNull();
    expect(cookieStorage.getItem('speaker.is-muted')).toBeNull();
  });

  it('treats a cookie with an unknown value as a null preference', () => {
    cookieStorage.setItem('speaker.tutor-level', 'fluent');
    cookieStorage.setItem('speaker.is-muted', 'maybe');
    expect(uiPreferencesCookieRepository.loadUiPreferences()).toEqual({
      tutorLevel: null,
      tutorScenario: null,
      tutorCorrectionMode: null,
      isMuted: null,
    });
  });
});
