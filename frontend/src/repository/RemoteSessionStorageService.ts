import { type StoredDialogueSessionDto } from '../dto/SessionHistoryDtos';
import { buildApiErrorMessage } from '../utils/ApiErrorUtils';
import {
  describeConnectionFailure,
  fetchResourceWithRequestTimeout,
} from '../utils/RequestTimeoutUtils';

const REQUEST_TIMEOUT_MS = 15000;

export class RemoteSessionStorageService {
  private readonly apiBaseUrl: string;

  constructor(apiBaseUrl: string) {
    this.apiBaseUrl = apiBaseUrl;
  }

  async loadSessionHistory(): Promise<StoredDialogueSessionDto[]> {
    const sessionListResponse = await this.requestJsonResource(
      `${this.apiBaseUrl}/api/sessions`,
      { method: 'GET' },
      'Loading session history failed',
    );
    const sessionListPayload = (await sessionListResponse.json()) as {
      sessions: StoredDialogueSessionDto[];
    };
    return Array.isArray(sessionListPayload.sessions) ? sessionListPayload.sessions : [];
  }

  async saveSessionIntoHistory(storedDialogueSessionDto: StoredDialogueSessionDto): Promise<void> {
    await this.requestJsonResource(
      `${this.apiBaseUrl}/api/sessions`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(storedDialogueSessionDto),
      },
      'Saving session failed',
    );
  }

  async removeSessionFromHistory(removedSessionId: string): Promise<void> {
    await this.requestJsonResource(
      `${this.apiBaseUrl}/api/sessions/${removedSessionId}`,
      {
        method: 'DELETE',
      },
      'Deleting session failed',
    );
  }

  async clearSessionHistory(): Promise<void> {
    const storedSessionDtos = await this.loadSessionHistory();
    for (const storedSessionDto of storedSessionDtos) {
      await this.removeSessionFromHistory(storedSessionDto.session_id);
    }
  }

  private async requestJsonResource(
    resourceUrl: string,
    requestInit: RequestInit,
    errorPrefix: string,
  ): Promise<Response> {
    let response: Response;
    try {
      response = await fetchResourceWithRequestTimeout(
        resourceUrl,
        requestInit,
        REQUEST_TIMEOUT_MS,
      );
    } catch (requestError: unknown) {
      throw describeConnectionFailure(requestError);
    }
    if (!response.ok) {
      const responseBodyText = await response.text();
      throw new Error(buildApiErrorMessage(errorPrefix, response.status, responseBodyText));
    }
    return response;
  }
}
