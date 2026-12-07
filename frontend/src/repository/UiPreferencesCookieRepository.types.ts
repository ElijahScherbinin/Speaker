export interface CookieOptions {
  expires?: string;
}

export interface CookieStorage {
  getItem(cookieName: string): string | null;
  setItem(cookieName: string, cookieValue: string, cookieAttributes?: CookieOptions): void;
  removeItem(cookieName: string): void;
}
