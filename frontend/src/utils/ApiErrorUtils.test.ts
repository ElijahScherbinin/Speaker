import { describe, expect, it } from 'vitest';

import { buildApiErrorMessage, extractApiDetailText } from './ApiErrorUtils';

describe('extractApiDetailText', () => {
  it('extracts string detail from a fastapi error body', () => {
    expect(extractApiDetailText('{"detail":"Recorded audio is empty"}')).toBe(
      'Recorded audio is empty',
    );
  });

  it('returns empty string for non-string detail', () => {
    expect(extractApiDetailText('{"detail":[{"msg":"bad"}]}')).toBe('');
  });

  it('returns empty string for non-json bodies', () => {
    expect(extractApiDetailText('Internal Server Error')).toBe('');
  });
});

describe('buildApiErrorMessage', () => {
  it('prefers the api detail over the http status', () => {
    expect(
      buildApiErrorMessage('Transcription failed', 400, '{"detail":"Recorded audio is empty"}'),
    ).toBe('Transcription failed: Recorded audio is empty');
  });

  it('falls back to the http status when detail is missing', () => {
    expect(buildApiErrorMessage('Transcription failed', 502, '')).toBe(
      'Transcription failed (HTTP 502)',
    );
  });
});
