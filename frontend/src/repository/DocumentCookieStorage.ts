import { type CookieOptions, type CookieStorage } from './UiPreferencesCookieRepository';

export class DocumentCookieStorage implements CookieStorage {
  private readonly ownerDocument: Document;

  constructor(ownerDocument: Document) {
    this.ownerDocument = ownerDocument;
  }

  getItem(cookieName: string): string | null {
    for (const cookiePair of this.ownerDocument.cookie.split(';')) {
      const trimmedCookiePair = cookiePair.trim();
      const separatorIndex = trimmedCookiePair.indexOf('=');
      if (separatorIndex < 0) {
        continue;
      }
      if (trimmedCookiePair.slice(0, separatorIndex) === cookieName) {
        return trimmedCookiePair.slice(separatorIndex + 1);
      }
    }
    return null;
  }

  setItem(cookieName: string, cookieValue: string, cookieAttributes?: CookieOptions): void {
    const expiresAttribute =
      cookieAttributes?.expires === undefined ? '' : `; expires=${cookieAttributes.expires}`;
    this.ownerDocument.cookie = `${cookieName}=${cookieValue}${expiresAttribute}; path=/`;
  }

  removeItem(cookieName: string): void {
    this.ownerDocument.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  }
}
