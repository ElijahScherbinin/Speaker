import type { DialogueTurnRequestDto, TranscriptionResponseDto } from '../dto/DialogueDtos';
import { CorrectionMapper } from '../mapper/CorrectionMapper';
import { MessageMapper } from '../mapper/MessageMapper';
import { DialogueRole } from '../model/DialogueRole';
import { type Correction } from '../model/Correction';
import { type Message } from '../model/Message';
import { TutorCorrectionMode } from '../model/TutorCorrectionMode';
import { TutorLevel } from '../model/TutorLevel';
import { TutorScenario } from '../model/TutorScenario';
import { SpeakerApiClient } from '../repository/SpeakerApiClient';
import { AudioQueuePlaybackService } from '../service/AudioQueuePlaybackService';
import { DialogueTurnStreamService } from '../service/DialogueTurnStreamService';
import { VoiceActivityDetectionService } from '../service/VoiceActivityDetectionService';

export class DialogueChatController {
  private readonly speakerApiClient: SpeakerApiClient;
  private readonly audioQueuePlaybackService: AudioQueuePlaybackService;
  private readonly dialogueTurnStreamService: DialogueTurnStreamService;
  private readonly voiceActivityDetectionService: VoiceActivityDetectionService;
  private readonly messageMapper: MessageMapper;
  private readonly correctionMapper: CorrectionMapper;
  private dialogueHistoryMessages: Message[] = [];
  private tutorLevel: TutorLevel = TutorLevel.BEGINNER;
  private tutorScenario: TutorScenario = TutorScenario.FREE_TALK;
  private tutorCorrectionMode: TutorCorrectionMode = TutorCorrectionMode.GENTLE;
  private apiBaseUrl: string;
  private isTutorTurnInFlight = false;
  private onHistoryChanged: (messages: readonly Message[]) => void = () => {};
  private onStatusChanged: (statusText: string) => void = () => {};
  private onTutorBusyChanged: (isTutorBusy: boolean) => void = () => {};
  private onVoiceLevelChanged: (voiceLevel: number) => void = () => {};
  private onCorrectionsAnalyzed: (corrections: readonly Correction[]) => void = () => {};

  constructor(
    speakerApiClient: SpeakerApiClient,
    audioQueuePlaybackService: AudioQueuePlaybackService,
    dialogueTurnStreamService: DialogueTurnStreamService,
    voiceActivityDetectionService: VoiceActivityDetectionService,
    apiBaseUrl: string,
  ) {
    this.speakerApiClient = speakerApiClient;
    this.audioQueuePlaybackService = audioQueuePlaybackService;
    this.dialogueTurnStreamService = dialogueTurnStreamService;
    this.voiceActivityDetectionService = voiceActivityDetectionService;
    this.messageMapper = new MessageMapper();
    this.correctionMapper = new CorrectionMapper();
    this.apiBaseUrl = apiBaseUrl;
    this.audioQueuePlaybackService.bindQueueDrained(() => {
      this.notifyTutorBusyState();
    });
  }

  bindHistoryChanged(onHistoryChanged: (messages: readonly Message[]) => void): void {
    this.onHistoryChanged = onHistoryChanged;
  }

  bindStatusChanged(onStatusChanged: (statusText: string) => void): void {
    this.onStatusChanged = onStatusChanged;
  }

  bindTutorBusyChanged(onTutorBusyChanged: (isTutorBusy: boolean) => void): void {
    this.onTutorBusyChanged = onTutorBusyChanged;
  }

  bindVoiceLevelChanged(onVoiceLevelChanged: (voiceLevel: number) => void): void {
    this.onVoiceLevelChanged = onVoiceLevelChanged;
  }

  bindCorrectionsAnalyzed(
    onCorrectionsAnalyzed: (corrections: readonly Correction[]) => void,
  ): void {
    this.onCorrectionsAnalyzed = onCorrectionsAnalyzed;
  }

  setTutorLevel(tutorLevel: TutorLevel): void {
    this.tutorLevel = tutorLevel;
  }

  setTutorScenario(tutorScenario: TutorScenario): void {
    this.tutorScenario = tutorScenario;
  }

  setTutorCorrectionMode(tutorCorrectionMode: TutorCorrectionMode): void {
    this.tutorCorrectionMode = tutorCorrectionMode;
  }

  async handleListeningStarted(): Promise<void> {
    await this.voiceActivityDetectionService.startMonitoring({
      onUtteranceRecorded: (utteranceAudioBlob: Blob) => {
        void this.handleDetectedUtterance(utteranceAudioBlob);
      },
      onVoiceLevelChanged: (voiceLevel: number) => {
        this.onVoiceLevelChanged(voiceLevel);
      },
      onUtteranceLimitReached: () => {
        this.onStatusChanged('Utterance limit reached (30s)');
      },
    });
  }

  handleListeningStopped(): void {
    void this.voiceActivityDetectionService.stopMonitoring();
  }

  get isVoiceMonitoringActive(): boolean {
    return this.voiceActivityDetectionService.isMonitoringActive;
  }

  clearDialogueHistory(): void {
    this.voiceActivityDetectionService.resetUtteranceState();
    this.dialogueTurnStreamService.interruptStreaming();
    this.audioQueuePlaybackService.clearQueuedChunks();
    this.dialogueHistoryMessages = [];
    this.onHistoryChanged(this.dialogueHistoryMessages);
  }

  restoreDialogueHistory(restoredMessages: readonly Message[]): void {
    this.dialogueHistoryMessages = [...restoredMessages];
    this.onHistoryChanged(this.dialogueHistoryMessages);
  }

  interruptTutorSpeech(): void {
    this.voiceActivityDetectionService.resetUtteranceState();
    this.dialogueTurnStreamService.interruptStreaming();
    this.audioQueuePlaybackService.clearQueuedChunks();
  }

  private async handleDetectedUtterance(utteranceAudioBlob: Blob): Promise<void> {
    if (this.isTutorTurnInFlight || this.audioQueuePlaybackService.isPlaybackActive) {
      this.onStatusChanged('Skipped while tutor was speaking');
      return;
    }
    await this.submitUtteranceAudio(utteranceAudioBlob);
  }

  private async submitUtteranceAudio(utteranceAudioBlob: Blob): Promise<void> {
    this.isTutorTurnInFlight = true;
    this.notifyTutorBusyState();
    try {
      this.onStatusChanged('Transcribing...');
      const transcriptionResponseDto: TranscriptionResponseDto =
        await this.speakerApiClient.transcribeRecordedAudio(utteranceAudioBlob, 'user-speech.wav');
      this.appendUserMessageWithTranscription(transcriptionResponseDto.transcribed_text);
      await this.requestTutorTurn();
      await this.requestCorrectionAnalysis(transcriptionResponseDto.transcribed_text);
    } finally {
      this.isTutorTurnInFlight = false;
      this.notifyTutorBusyState();
    }
  }

  private notifyTutorBusyState(): void {
    const isTutorBusy = this.isTutorTurnInFlight || this.audioQueuePlaybackService.isPlaybackActive;
    if (isTutorBusy) {
      this.voiceActivityDetectionService.pauseUtteranceDetection();
    } else {
      this.voiceActivityDetectionService.resumeUtteranceDetection();
    }
    this.onTutorBusyChanged(isTutorBusy);
  }

  private async requestTutorTurn(): Promise<void> {
    this.onStatusChanged('Tutor is thinking...');
    const tutorMessage: Message = { role: DialogueRole.TUTOR, text: '' };
    this.dialogueHistoryMessages = [...this.dialogueHistoryMessages, tutorMessage];
    const dialogueTurnRequestDto: DialogueTurnRequestDto = {
      dialogue_history_messages: this.messageMapper.toDtoList(
        this.dialogueHistoryMessages.slice(0, -1),
      ),
      user_text: this.obtainLastUserText(),
      tutor_level: this.tutorLevel,
      tutor_scenario: this.tutorScenario,
      tutor_correction_mode: this.tutorCorrectionMode,
    };
    await this.dialogueTurnStreamService.streamDialogueTurn(
      JSON.stringify(dialogueTurnRequestDto),
      this.apiBaseUrl,
      {
        onToken: (tokenText: string) => {
          tutorMessage.text += tokenText;
          this.onHistoryChanged(this.dialogueHistoryMessages);
        },
        onSentenceComplete: (sentenceText: string) => {
          void this.enqueueSentenceSpeech(sentenceText);
        },
        onDone: () => {
          this.onStatusChanged('Ready');
        },
        onError: (streamError: unknown) => {
          this.onStatusChanged(
            `Error: ${streamError instanceof Error ? streamError.message : streamError}`,
          );
        },
      },
    );
  }

  private async enqueueSentenceSpeech(sentenceText: string): Promise<void> {
    const synthesizedSpeechBlob = await this.speakerApiClient.synthesizeTutorSpeech({
      text: sentenceText,
    });
    const synthesizedSpeechUrl = URL.createObjectURL(synthesizedSpeechBlob);
    this.audioQueuePlaybackService.enqueueSpeechChunk(synthesizedSpeechUrl);
  }

  private appendUserMessageWithTranscription(transcribedText: string): void {
    const userMessage: Message = { role: DialogueRole.USER, text: transcribedText };
    this.dialogueHistoryMessages = [...this.dialogueHistoryMessages, userMessage];
    this.onHistoryChanged(this.dialogueHistoryMessages);
  }

  private obtainLastUserText(): string {
    const lastUserMessage = [...this.dialogueHistoryMessages]
      .reverse()
      .find((message) => message.role === 'user');
    return lastUserMessage?.text ?? '';
  }

  private async requestCorrectionAnalysis(analyzedUserText: string): Promise<void> {
    if (this.tutorCorrectionMode === TutorCorrectionMode.GENTLE) {
      return;
    }
    this.onStatusChanged('Analyzing mistakes...');
    try {
      const correctionReportDto = await this.speakerApiClient.analyzeStudentUtterance({
        user_text: analyzedUserText,
        tutor_level: this.tutorLevel,
      });
      const analyzedCorrections = this.correctionMapper.toDomainList(
        correctionReportDto.corrections,
      );
      this.onCorrectionsAnalyzed(analyzedCorrections);
    } catch {
      this.onStatusChanged('Correction analysis unavailable');
    } finally {
      this.onStatusChanged('Ready');
    }
  }
}
