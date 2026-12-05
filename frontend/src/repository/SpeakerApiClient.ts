import type {
  DialogueTurnRequestDto,
  DialogueTurnResponseDto,
  SpeechSynthesisRequestDto,
  TranscriptionResponseDto,
} from '../dto/DialogueDtos';
import type { CorrectionAnalysisRequestDto, CorrectionReportDto } from '../dto/CorrectionDtos';
import { TranscriptionLanguage } from '../model/TranscriptionLanguage';
import { buildApiErrorMessage } from '../utils/ApiErrorUtils';
import {
  describeConnectionFailure,
  fetchResourceWithRequestTimeout,
} from '../utils/RequestTimeoutUtils';

const REQUEST_TIMEOUT_MS = 45000;

export class SpeakerApiClient {
  private readonly apiBaseUrl: string;

  constructor(apiBaseUrl: string) {
    this.apiBaseUrl = apiBaseUrl;
  }

  async transcribeRecordedAudio(
    recordedAudioBlob: Blob,
    recordedAudioFileName: string,
    transcriptionLanguage: TranscriptionLanguage,
  ): Promise<TranscriptionResponseDto> {
    const recordedAudioFormData = new FormData();
    recordedAudioFormData.append('recorded_audio', recordedAudioBlob, recordedAudioFileName);
    const requestQuery = new URLSearchParams({
      transcription_language: transcriptionLanguage,
    });
    const response = await this.requestJsonResource(
      `${this.apiBaseUrl}/api/dialogue/transcribe?${requestQuery.toString()}`,
      { method: 'POST', body: recordedAudioFormData },
      'Transcription failed',
    );
    return (await response.json()) as TranscriptionResponseDto;
  }

  async sendDialogueTurn(
    dialogueTurnRequestDto: DialogueTurnRequestDto,
  ): Promise<DialogueTurnResponseDto> {
    const response = await this.requestJsonResource(
      `${this.apiBaseUrl}/api/dialogue/turn`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dialogueTurnRequestDto),
      },
      'Dialogue turn failed',
    );
    return (await response.json()) as DialogueTurnResponseDto;
  }

  async synthesizeTutorSpeech(speechSynthesisRequestDto: SpeechSynthesisRequestDto): Promise<Blob> {
    const response = await this.requestJsonResource(
      `${this.apiBaseUrl}/api/dialogue/synthesize`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(speechSynthesisRequestDto),
      },
      'Speech synthesis failed',
    );
    return await response.blob();
  }

  async analyzeStudentUtterance(
    correctionAnalysisRequestDto: CorrectionAnalysisRequestDto,
  ): Promise<CorrectionReportDto> {
    const response = await this.requestJsonResource(
      `${this.apiBaseUrl}/api/corrections/analyze`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(correctionAnalysisRequestDto),
      },
      'Correction analysis failed',
    );
    return (await response.json()) as CorrectionReportDto;
  }

  async fetchHealthReport(): Promise<{
    is_ready: boolean;
    services: Array<{ service_name: string; state: string }>;
  }> {
    const response = await this.requestJsonResource(
      `${this.apiBaseUrl}/api/health`,
      { method: 'GET' },
      'Health check failed',
    );
    return (await response.json()) as {
      is_ready: boolean;
      services: Array<{ service_name: string; state: string }>;
    };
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
