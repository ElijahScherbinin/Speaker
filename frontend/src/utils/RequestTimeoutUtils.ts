export const DEFAULT_REQUEST_TIMEOUT_MS = 45000;

export async function fetchResourceWithRequestTimeout(
  resourceUrl: string,
  requestInit: RequestInit,
  requestTimeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const requestAbortController = new AbortController();
  const requestTimeoutHandle = setTimeout(() => {
    requestAbortController.abort();
  }, requestTimeoutMs);
  try {
    return await fetch(resourceUrl, { ...requestInit, signal: requestAbortController.signal });
  } catch (requestError: unknown) {
    throw describeRequestFailure(requestError, requestTimeoutMs);
  } finally {
    clearTimeout(requestTimeoutHandle);
  }
}

export function describeRequestFailure(requestError: unknown, requestTimeoutMs: number): Error {
  if (isRequestAbortError(requestError)) {
    return new Error(`Request timed out after ${Math.round(requestTimeoutMs / 1000)} seconds`);
  }
  return describeConnectionFailure(requestError);
}

export function describeConnectionFailure(requestError: unknown): Error {
  if (requestError instanceof TypeError) {
    return new Error('Cannot reach the backend service. Check that it is running');
  }
  return requestError instanceof Error ? requestError : new Error(String(requestError));
}

export function isRequestAbortError(requestError: unknown): boolean {
  return requestError instanceof DOMException && requestError.name === 'AbortError';
}
