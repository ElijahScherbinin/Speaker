import { describe, expect, it } from 'vitest';

import { resolveStatusVisualState } from './StatusStateUtils';

describe('resolveStatusVisualState', () => {
  it('maps error messages to the error state', () => {
    expect(resolveStatusVisualState('Error: transcription failed')).toBe('error');
  });

  it('maps skipped and limit messages to the warning state', () => {
    expect(resolveStatusVisualState('Skipped while tutor was speaking')).toBe('warning');
    expect(resolveStatusVisualState('Utterance limit reached (30s)')).toBe('warning');
  });

  it('maps processing messages to the busy state', () => {
    expect(resolveStatusVisualState('Transcribing...')).toBe('busy');
    expect(resolveStatusVisualState('Tutor is thinking...')).toBe('busy');
    expect(resolveStatusVisualState('Analyzing mistakes...')).toBe('busy');
  });

  it('maps listening messages to the listening state', () => {
    expect(resolveStatusVisualState('Listening... just speak after the tutor finishes')).toBe(
      'listening',
    );
  });

  it('maps everything else to the idle state', () => {
    expect(resolveStatusVisualState('Ready')).toBe('idle');
    expect(resolveStatusVisualState('Previous session restored')).toBe('idle');
  });
});
