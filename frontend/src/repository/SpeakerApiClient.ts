import type {
  DialogueTurnRequestDto,
  DialogueTurnResponseDto,
  SpeechSynthesisRequestDto,
  TranscriptionResponseDto,
} from '../dto/DialogueDtos';
import type { CorrectionAnalysisRequestDto, CorrectionReportDto } from '../dto/CorrectionDtos';

export class SpeakerApiClient {
  private readonly apiBaseUrl: string;

  constructor(apiBaseUrl: string) {
    this.apiBaseUrl = apiBaseUrl;
  }

  async transcribeRecordedAudio(
    recordedAudioBlob: Blob,
    recordedAudioFileName: string,
  ): Promise<TranscriptionResponseDto> {
    const recordedAudioFormData = new FormData();
    recordedAudioFormData.append('recorded_audio', recordedAudioBlob, recordedAudioFileName);
    const response = await fetch(`${this.apiBaseUrl}/api/dialogue/transcribe`, {
      method: 'POST',
      body: recordedAudioFormData,
    });
    if (!response.ok) {
      throw new Error(`Transcription failed: ${response.status}`);
    }
    return (await response.json()) as TranscriptionResponseDto;
  }

  async sendDialogueTurn(
    dialogueTurnRequestDto: DialogueTurnRequestDto,
  ): Promise<DialogueTurnResponseDto> {
    const response = await fetch(`${this.apiBaseUrl}/api/dialogue/turn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dialogueTurnRequestDto),
    });
    if (!response.ok) {
      throw new Error(`Dialogue turn failed: ${response.status}`);
    }
    return (await response.json()) as DialogueTurnResponseDto;
  }

  async synthesizeTutorSpeech(speechSynthesisRequestDto: SpeechSynthesisRequestDto): Promise<Blob> {
    const response = await fetch(`${this.apiBaseUrl}/api/dialogue/synthesize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(speechSynthesisRequestDto),
    });
    if (!response.ok) {
      throw new Error(`Speech synthesis failed: ${response.status}`);
    }
    return await response.blob();
  }

  async analyzeStudentUtterance(
    correctionAnalysisRequestDto: CorrectionAnalysisRequestDto,
  ): Promise<CorrectionReportDto> {
    const response = await fetch(`${this.apiBaseUrl}/api/corrections/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(correctionAnalysisRequestDto),
    });
    if (!response.ok) {
      throw new Error(`Correction analysis failed: ${response.status}`);
    }
    return (await response.json()) as CorrectionReportDto;
  }

  async fetchHealthReport(): Promise<{
    is_ready: boolean;
    services: Array<{ service_name: string; state: string }>;
  }> {
    const response = await fetch(`${this.apiBaseUrl}/api/health`);
    if (!response.ok) {
      throw new Error(`Health check failed: ${response.status}`);
    }
    return (await response.json()) as {
      is_ready: boolean;
      services: Array<{ service_name: string; state: string }>;
    };
  }
}
