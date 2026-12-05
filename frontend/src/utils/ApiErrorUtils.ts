export function buildApiErrorMessage(
  errorPrefix: string,
  responseStatus: number,
  responseBodyText: string,
): string {
  const detailText = extractApiDetailText(responseBodyText);
  return detailText.length > 0
    ? `${errorPrefix}: ${detailText}`
    : `${errorPrefix} (HTTP ${responseStatus})`;
}

export function extractApiDetailText(responseBodyText: string): string {
  try {
    const parsedBody: unknown = JSON.parse(responseBodyText);
    if (parsedBody !== null && typeof parsedBody === 'object' && 'detail' in parsedBody) {
      const detailValue = (parsedBody as Record<string, unknown>).detail;
      if (typeof detailValue === 'string') {
        return detailValue;
      }
    }
  } catch {
    return '';
  }
  return '';
}
