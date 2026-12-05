import { describe, expect, it } from 'vitest';

import { describeRequestFailure, isRequestAbortError } from './RequestTimeoutUtils';

describe('describeRequestFailure', () => {
  it('describes abort errors as request timeouts', () => {
    const abortError = new DOMException('The user aborted a request.', 'AbortError');
    expect(describeRequestFailure(abortError, 45000).message).toBe(
      'Request timed out after 45 seconds',
    );
  });

  it('describes network failures as backend unavailability', () => {
    expect(describeRequestFailure(new TypeError('Failed to fetch'), 45000).message).toBe(
      'Cannot reach the backend service. Check that it is running',
    );
  });

  it('passes through regular error objects', () => {
    const regularError = new Error('Transcription failed: 500');
    expect(describeRequestFailure(regularError, 45000).message).toBe('Transcription failed: 500');
  });
});

describe('isRequestAbortError', () => {
  it('recognizes abort dom exceptions', () => {
    expect(isRequestAbortError(new DOMException('aborted', 'AbortError'))).toBe(true);
  });

  it('rejects other errors', () => {
    expect(isRequestAbortError(new Error('boom'))).toBe(false);
  });
});
