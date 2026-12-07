import { describe, expect, it } from 'vitest';

import { DocumentCookieStorage } from './DocumentCookieStorage';

class InMemoryCookieDocumentStub {
  cookieValue = '';

  get cookie(): string {
    return this.cookieValue;
  }

  set cookie(newCookieString: string) {
    const separatorIndex = newCookieString.indexOf('=');
    const cookieName = newCookieString.slice(0, separatorIndex);
    const cookieAttributes = newCookieString.slice(separatorIndex + 1);
    const cookiePairs = this.cookieValue === '' ? [] : this.cookieValue.split('; ');
    const survivingCookiePairs = cookiePairs.filter(
      (cookiePair) => cookiePair.slice(0, cookiePair.indexOf('=')) !== cookieName,
    );
    const isExpiredCookie = cookieAttributes.includes('expires=Thu, 01 Jan 1970');
    if (!isExpiredCookie) {
      survivingCookiePairs.push(`${cookieName}=${cookieAttributes.split(';')[0] ?? ''}`);
    }
    this.cookieValue = survivingCookiePairs.join('; ');
  }
}

describe('DocumentCookieStorage', () => {
  const cookieDocument = new InMemoryCookieDocumentStub();
  const documentCookieStorage = new DocumentCookieStorage(cookieDocument);

  it('stores a single preference pair and reads it back', () => {
    documentCookieStorage.setItem('speaker.ui-preferences', 'tutor_level=pre_beginner', {
      expires: 'Tue, 07 Dec 2027 00:00:00 GMT',
    });
    expect(documentCookieStorage.getItem('speaker.ui-preferences')).toBe(
      'tutor_level=pre_beginner',
    );
    expect(cookieDocument.cookie).toContain('tutor_level%3Dpre_beginner');
  });

  it('keeps every serialized preference intact including separators', () => {
    const storedPreferences =
      'tutor_level=pre_beginner;tutor_scenario=free_talk;tutor_correction_mode=strict;is_muted=true';
    documentCookieStorage.setItem('speaker.ui-preferences', storedPreferences, {
      expires: 'Tue, 07 Dec 2027 00:00:00 GMT',
    });
    expect(documentCookieStorage.getItem('speaker.ui-preferences')).toBe(storedPreferences);
  });

  it('returns null for a missing cookie', () => {
    expect(documentCookieStorage.getItem('speaker.unknown-cookie')).toBeNull();
  });

  it('removes the cookie', () => {
    documentCookieStorage.setItem('speaker.ui-preferences', 'tutor_level=pre_beginner', {
      expires: 'Tue, 07 Dec 2027 00:00:00 GMT',
    });
    documentCookieStorage.removeItem('speaker.ui-preferences');
    expect(documentCookieStorage.getItem('speaker.ui-preferences')).toBeNull();
  });
});
