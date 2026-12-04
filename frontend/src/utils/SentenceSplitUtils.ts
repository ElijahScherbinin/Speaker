const SENTENCE_END_REGEX = /[.!?](\s|$)/;
const ABBREVIATION_EXCEPTIONS = new Set([
  'mr',
  'mrs',
  'ms',
  'dr',
  'st',
  'e.g',
  'i.e',
  'etc',
  'vs',
  'approx',
  'no',
]);
const NUMBER_DOT_REGEX = /\d\.\d*$/;

export interface SentenceSplitResult {
  sentence: string | null;
  remainingText: string;
}

export function appendTokenAndSplit(streamBuffer: string, tokenText: string): SentenceSplitResult {
  const updatedBuffer = streamBuffer + tokenText;
  return extractSentence(updatedBuffer);
}

export function extractSentence(streamBuffer: string): SentenceSplitResult {
  let searchOffset = 0;
  for (;;) {
    const match = streamBuffer.slice(searchOffset).match(SENTENCE_END_REGEX);
    if (match === null || match.index === undefined) {
      return { sentence: null, remainingText: streamBuffer };
    }
    const matchPosition = searchOffset + match.index;
    const splitPosition = matchPosition + 1;
    const candidateSentence = streamBuffer.slice(0, splitPosition).trim();
    if (
      isProtectedAbbreviation(candidateSentence) ||
      isRepeatedPunctuation(streamBuffer, matchPosition)
    ) {
      searchOffset = splitPosition;
      continue;
    }
    if (candidateSentence.length === 0) {
      return { sentence: null, remainingText: streamBuffer.slice(splitPosition + 1) };
    }
    return {
      sentence: candidateSentence,
      remainingText: streamBuffer.slice(splitPosition).trimStart(),
    };
  }
}

export function flushRemainingText(streamBuffer: string): string {
  const trimmedText = streamBuffer.trim();
  return trimmedText.length > 0 ? trimmedText : '';
}

function isProtectedAbbreviation(candidateSentence: string): boolean {
  const lastWord = candidateSentence.slice(0, -1).split(/\s/).pop()?.toLowerCase();
  if (lastWord === undefined) {
    return false;
  }
  return ABBREVIATION_EXCEPTIONS.has(lastWord) || NUMBER_DOT_REGEX.test(candidateSentence);
}

function isRepeatedPunctuation(streamBuffer: string, matchPosition: number): boolean {
  const previousChar = streamBuffer.slice(matchPosition - 1, matchPosition);
  const nextChar = streamBuffer.slice(matchPosition + 1, matchPosition + 2);
  return /[.!?]/.test(previousChar) || /[.!?]/.test(nextChar);
}
