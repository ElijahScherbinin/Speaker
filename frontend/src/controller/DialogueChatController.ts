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
import { SpeechCaptureService, type SpeechCaptureHandlers } from '../service/SpeechCaptureService';
import { RealtimeTranscriptionStreamService } from '../service/RealtimeTranscriptionStreamService';

export interface RewindResult {
  isRewound: boolean;
  removedMessage: Message | null;
}

export class DialogueChatController {
  private readonly speakerApiClient: SpeakerApiClient;
  private readonly audioQueuePlaybackService: AudioQueuePlaybackService;
  private readonly dialogueTurnStreamService: DialogueTurnStreamService;
  private readonly speechCaptureService: SpeechCaptureService;
  private readonly realtimeTranscriptionStreamService: RealtimeTranscriptionStreamService;
  private readonly messageMapper: MessageMapper;
  private readonly correctionMapper: CorrectionMapper;
  private dialogueHistoryMessages: Message[] = [];
  private tutorLevel: TutorLevel = TutorLevel.BEGINNER;
  private tutorScenario: TutorScenario = TutorScenario.FREE_TALK;
  private tutorCorrectionMode: TutorCorrectionMode = TutorCorrectionMode.GENTLE;
  private apiBaseUrl: string;
  private isTutorReplyPending = false;
  private pendingSentenceSynthesisCount = 0;
  private pendingInterimAudioBlobs: Blob[] = [];
  private interimTranscriptTexts: string[] = [];
  private isInterimTranscriptionInFlight = false;
  private readonly captureHandlers: SpeechCaptureHandlers;
  private onHistoryChanged: (messages: readonly Message[]) => void = () => {};
  private onDialogueTurnCompleted: () => void = () => {};
  private onStatusChanged: (statusText: string) => void = () => {};
  private onTutorBusyChanged: (isTutorBusy: boolean) => void = () => {};
  private onVoiceLevelChanged: (voiceLevel: number) => void = () => {};
  private onCorrectionsAnalyzed: (corrections: readonly Correction[]) => void = () => {};
  private onDraftTextChanged: (draftText: string) => void = () => {};
  private onRecordingStateChanged: (isRecording: boolean) => void = () => {};

  constructor(
    speakerApiClient: SpeakerApiClient,
    audioQueuePlaybackService: AudioQueuePlaybackService,
    dialogueTurnStreamService: DialogueTurnStreamService,
    speechCaptureService: SpeechCaptureService,
    realtimeTranscriptionStreamService: RealtimeTranscriptionStreamService,
    apiBaseUrl: string,
  ) {
    this.speakerApiClient = speakerApiClient;
    this.audioQueuePlaybackService = audioQueuePlaybackService;
    this.dialogueTurnStreamService = dialogueTurnStreamService;
    this.speechCaptureService = speechCaptureService;
    this.realtimeTranscriptionStreamService = realtimeTranscriptionStreamService;
    this.messageMapper = new MessageMapper();
    this.correctionMapper = new CorrectionMapper();
    this.apiBaseUrl = apiBaseUrl;
    this.captureHandlers = {
      onUtteranceRecorded: (utteranceAudioBlob: Blob) => {
        void this.handleRecordedUtterance(utteranceAudioBlob);
      },
      onInterimUtteranceRecorded: (interimAudioBlob: Blob) => {
        this.pendingInterimAudioBlobs.push(interimAudioBlob);
        void this.drainInterimTranscriptionQueue();
      },
      onVoiceLevelChanged: (voiceLevel: number) => {
        this.onVoiceLevelChanged(voiceLevel);
      },
      onUtteranceLimitReached: () => {
        this.onStatusChanged('Utterance limit reached (30s)');
      },
      onPcmFrameRecorded: (frameSamples: Float32Array) => {
        this.realtimeTranscriptionStreamService.appendRecordedFrame(
          frameSamples,
          this.speechCaptureService.sourceSampleRate,
        );
      },
    };
    this.audioQueuePlaybackService.bindQueueDrained(() => {
      this.notifyTutorBusyState();
    });
    this.audioQueuePlaybackService.bindPlaybackStarted(() => {
      this.notifyTutorBusyState();
    });
  }

  bindHistoryChanged(onHistoryChanged: (messages: readonly Message[]) => void): void {
    this.onHistoryChanged = onHistoryChanged;
  }

  bindDialogueTurnCompleted(onDialogueTurnCompleted: () => void): void {
    this.onDialogueTurnCompleted = onDialogueTurnCompleted;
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

  bindDraftTextChanged(onDraftTextChanged: (draftText: string) => void): void {
    this.onDraftTextChanged = onDraftTextChanged;
  }

  bindRecordingStateChanged(onRecordingStateChanged: (isRecording: boolean) => void): void {
    this.onRecordingStateChanged = onRecordingStateChanged;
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

  async handleRecordButtonClicked(): Promise<void> {
    if (this.isTutorReplyPending || this.audioQueuePlaybackService.isPlaybackActive) {
      this.onStatusChanged('Skipped while tutor is speaking');
      return;
    }
    try {
      if (this.speechCaptureService.isRecording) {
        await this.finishRecordingWithStreamTranscript();
        return;
      }
      this.onDraftTextChanged('');
      this.resetInterimTranscriptionState();
      await this.speechCaptureService.startRecordingSession();
      await this.realtimeTranscriptionStreamService.startStream(this.apiBaseUrl, {
        onPartialTranscript: (partialTranscriptText: string) => {
          this.onDraftTextChanged(partialTranscriptText);
        },
        onFinalTranscript: (finalTranscriptText: string) => {
          this.onDraftTextChanged(finalTranscriptText);
          this.onStatusChanged('Live transcription updated');
        },
        onStreamError: (streamError: Error) => {
          this.onStatusChanged(`Error: ${streamError.message}`);
        },
      });
      this.speechCaptureService.bindCaptureHandlers(this.captureHandlers);
      this.speechCaptureService.startUtteranceRecording();
      this.onRecordingStateChanged(true);
      this.onStatusChanged('Recording... press the microphone again to finish');
    } catch (captureError: unknown) {
      this.onStatusChanged(
        `Error: ${captureError instanceof Error ? captureError.message : captureError}`,
      );
    }
  }

  private async finishRecordingWithStreamTranscript(): Promise<void> {
    this.speechCaptureService.stopUtteranceRecording();
    this.onRecordingStateChanged(false);
    await this.speechCaptureService.stopRecordingSession();
    await this.realtimeTranscriptionStreamService.stopStream();
    this.pendingInterimAudioBlobs = [];
    const streamTranscriptText = this.realtimeTranscriptionStreamService.lastFinalTranscript;
    if (streamTranscriptText.trim().length > 0) {
      this.onDraftTextChanged(streamTranscriptText.trim());
      this.onStatusChanged('Ready');
      return;
    }
    this.onStatusChanged('Transcribing...');
  }

  handleCancelRecordingClicked(): void {
    this.resetInterimTranscriptionState();
    this.speechCaptureService.cancelUtteranceRecording();
    void this.realtimeTranscriptionStreamService.stopStream();
    this.onRecordingStateChanged(false);
    this.onStatusChanged('Recording cancelled');
  }

  async handleSubmitButtonClicked(submittedText: string): Promise<void> {
    const trimmedText = submittedText.trim();
    if (trimmedText.length === 0) {
      this.onStatusChanged('Type a message or record your speech first');
      return;
    }
    if (this.isTutorReplyPending || this.audioQueuePlaybackService.isPlaybackActive) {
      this.onStatusChanged('Skipped while tutor was speaking');
      return;
    }
    this.onDraftTextChanged('');
    await this.submitUserUtteranceText(trimmedText);
  }

  clearDialogueHistory(): void {
    this.speechCaptureService.resetUtteranceState();
    this.dialogueTurnStreamService.interruptStreaming();
    this.audioQueuePlaybackService.clearQueuedChunks();
    this.dialogueHistoryMessages = [];
    this.onHistoryChanged(this.dialogueHistoryMessages);
  }

  rewindDialogueToMessageIndex(rewindMessageIndex: number): RewindResult {
    const notRewoundResult: RewindResult = { isRewound: false, removedMessage: null };
    if (this.isTutorReplyPending || this.audioQueuePlaybackService.isPlaybackActive) {
      this.onStatusChanged('Skipped while tutor is answering');
      return notRewoundResult;
    }
    const rewindTargetMessage = this.dialogueHistoryMessages[rewindMessageIndex];
    if (
      rewindTargetMessage === undefined ||
      rewindTargetMessage.role !== DialogueRole.USER ||
      rewindMessageIndex >= this.dialogueHistoryMessages.length - 1
    ) {
      return notRewoundResult;
    }
    this.dialogueTurnStreamService.interruptStreaming();
    this.audioQueuePlaybackService.clearQueuedChunks();
    this.dialogueHistoryMessages = this.dialogueHistoryMessages.slice(0, rewindMessageIndex);
    this.onHistoryChanged(this.dialogueHistoryMessages);
    return { isRewound: true, removedMessage: rewindTargetMessage };
  }

  restoreDialogueHistory(restoredMessages: readonly Message[]): void {
    this.dialogueHistoryMessages = [...restoredMessages];
    this.onHistoryChanged(this.dialogueHistoryMessages);
  }

  interruptTutorSpeech(): void {
    this.speechCaptureService.resetUtteranceState();
    this.dialogueTurnStreamService.interruptStreaming();
    this.audioQueuePlaybackService.clearQueuedChunks();
  }

  get isVoiceMonitoringActive(): boolean {
    return this.speechCaptureService.isMonitoringActive;
  }

  get isTutorTurnInFlight(): boolean {
    return this.isTutorReplyPending;
  }

  private async drainInterimTranscriptionQueue(): Promise<void> {
    if (this.isInterimTranscriptionInFlight) {
      return;
    }
    const interimAudioBlob = this.pendingInterimAudioBlobs.shift();
    if (interimAudioBlob === undefined) {
      return;
    }
    this.isInterimTranscriptionInFlight = true;
    try {
      const transcriptionResponseDto: TranscriptionResponseDto =
        await this.speakerApiClient.transcribeRecordedAudio(interimAudioBlob, 'interim.wav');
      const interimTranscriptText = transcriptionResponseDto.transcribed_text.trim();
      if (
        interimTranscriptText.length > 0 &&
        this.realtimeTranscriptionStreamService.lastFinalTranscript.trim().length === 0
      ) {
        this.interimTranscriptTexts.push(interimTranscriptText);
        this.onDraftTextChanged(this.interimTranscriptTexts.join(' '));
      }
    } catch {
      this.onStatusChanged('Live transcription unavailable');
    } finally {
      this.isInterimTranscriptionInFlight = false;
      if (this.speechCaptureService.isRecording) {
        void this.drainInterimTranscriptionQueue();
      }
    }
  }

  private resetInterimTranscriptionState(): void {
    this.pendingInterimAudioBlobs = [];
    this.interimTranscriptTexts = [];
    this.isInterimTranscriptionInFlight = false;
  }

  private async handleRecordedUtterance(utteranceAudioBlob: Blob): Promise<void> {
    this.onRecordingStateChanged(false);
    if (this.realtimeTranscriptionStreamService.lastFinalTranscript.trim().length > 0) {
      return;
    }
    await this.transcribeRecordedUtteranceAudio(utteranceAudioBlob);
  }

  private async transcribeRecordedUtteranceAudio(utteranceAudioBlob: Blob): Promise<void> {
    try {
      this.onStatusChanged('Transcribing...');
      const transcriptionResponseDto: TranscriptionResponseDto =
        await this.speakerApiClient.transcribeRecordedAudio(utteranceAudioBlob, 'user-speech.wav');
      this.onDraftTextChanged(transcriptionResponseDto.transcribed_text);
      this.onStatusChanged('Ready');
    } catch (transcriptionError: unknown) {
      this.onStatusChanged(
        `Error: ${
          transcriptionError instanceof Error ? transcriptionError.message : transcriptionError
        }`,
      );
    }
  }

  private async submitUserUtteranceText(userText: string): Promise<void> {
    this.isTutorReplyPending = true;
    this.notifyTutorBusyState();
    try {
      this.appendUserMessageWithText(userText);
      await this.requestTutorTurn();
      await this.waitForPendingSentenceSynthesis();
      await this.requestCorrectionAnalysis(userText);
    } finally {
      this.isTutorReplyPending = false;
      this.notifyTutorBusyState();
      this.onDialogueTurnCompleted();
    }
  }

  private async waitForPendingSentenceSynthesis(): Promise<void> {
    while (this.pendingSentenceSynthesisCount > 0) {
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 50));
    }
  }

  private notifyTutorBusyState(): void {
    const isTutorBusy = this.isTutorReplyPending || this.audioQueuePlaybackService.isPlaybackActive;
    if (isTutorBusy) {
      this.speechCaptureService.resetUtteranceState();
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
    if (this.audioQueuePlaybackService.isMuted) {
      return;
    }
    this.pendingSentenceSynthesisCount += 1;
    try {
      const synthesizedSpeechBlob = await this.speakerApiClient.synthesizeTutorSpeech({
        text: sentenceText,
      });
      const synthesizedSpeechUrl = URL.createObjectURL(synthesizedSpeechBlob);
      this.audioQueuePlaybackService.enqueueSpeechChunk(synthesizedSpeechUrl);
    } catch (synthesisError: unknown) {
      this.onStatusChanged(
        `Error: ${synthesisError instanceof Error ? synthesisError.message : synthesisError}`,
      );
    } finally {
      this.pendingSentenceSynthesisCount -= 1;
    }
  }

  private appendUserMessageWithText(userText: string): void {
    const userMessage: Message = { role: DialogueRole.USER, text: userText };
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
