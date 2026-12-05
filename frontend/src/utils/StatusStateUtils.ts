export type StatusVisualState = 'idle' | 'listening' | 'busy' | 'warning' | 'error';

const ERROR_STATUS_PREFIX = 'Error:';
const WARNING_STATUS_PREFIXES = ['Skipped while tutor was speaking', 'Utterance limit reached'];
const BUSY_STATUS_PREFIXES = ['Transcribing', 'Tutor is thinking', 'Analyzing mistakes'];
const LISTENING_STATUS_PREFIXES = ['Listening'];

export function resolveStatusVisualState(statusText: string): StatusVisualState {
  if (statusText.startsWith(ERROR_STATUS_PREFIX)) {
    return 'error';
  }
  if (hasAnyPrefix(statusText, WARNING_STATUS_PREFIXES)) {
    return 'warning';
  }
  if (hasAnyPrefix(statusText, BUSY_STATUS_PREFIXES)) {
    return 'busy';
  }
  if (hasAnyPrefix(statusText, LISTENING_STATUS_PREFIXES)) {
    return 'listening';
  }
  return 'idle';
}

function hasAnyPrefix(statusText: string, statusPrefixes: readonly string[]): boolean {
  return statusPrefixes.some((statusPrefix) => statusText.startsWith(statusPrefix));
}
