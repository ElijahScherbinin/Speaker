import { describe, expect, it } from 'vitest';

import { appendTokenAndSplit, extractSentence, flushRemainingText } from './SentenceSplitUtils';

describe('appendTokenAndSplit', () => {
  it('returns null until a sentence end punctuation arrives', () => {
    let result = appendTokenAndSplit('', 'Hello');
    expect(result.sentence).toBeNull();
    result = appendTokenAndSplit(result.remainingText, ' world');
    expect(result.sentence).toBeNull();
    result = appendTokenAndSplit(result.remainingText, '.');
    expect(result.sentence).toBe('Hello world.');
    expect(result.remainingText).toBe('');
  });

  it('splits streamed text into successive sentences', () => {
    let result = appendTokenAndSplit('', 'How are you? ');
    expect(result.sentence).toBe('How are you?');
    result = appendTokenAndSplit(result.remainingText, 'I am fine!');
    expect(result.sentence).toBe('I am fine!');
    expect(result.remainingText).toBe('');
  });
});

describe('extractSentence exceptions', () => {
  it('does not split on Mr. abbreviation', () => {
    const result = extractSentence('Mr. Smith');
    expect(result.sentence).toBeNull();
    expect(result.remainingText).toBe('Mr. Smith');
  });

  it('does not split on Mrs. and Dr. abbreviations', () => {
    expect(extractSentence('Mrs. Brown').sentence).toBeNull();
    expect(extractSentence('Ask Dr. Lee').sentence).toBeNull();
  });

  it('does not split on e.g.', () => {
    const result = extractSentence('Take e.g. apples');
    expect(result.sentence).toBeNull();
  });

  it('does not split decimal numbers like 3.14', () => {
    const result = extractSentence('The value is 3.14');
    expect(result.sentence).toBeNull();
  });

  it('does not split on ellipsis', () => {
    const result = extractSentence('Well...');
    expect(result.sentence).toBeNull();
  });

  it('splits after abbreviation when real sentence follows', () => {
    const result = extractSentence('Mr. Smith went home.');
    expect(result.sentence).toBe('Mr. Smith went home.');
  });
});

describe('flushRemainingText', () => {
  it('returns remaining text as final sentence', () => {
    expect(flushRemainingText('See you later')).toBe('See you later');
  });

  it('returns empty string for whitespace-only buffer', () => {
    expect(flushRemainingText('   ')).toBe('');
  });
});
