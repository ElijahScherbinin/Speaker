import type { DialogueTurnRequestDto, TranscriptionResponseDto } from '../dto/DialogueDtos';
import { MessageMapper } from '../mapper/MessageMapper';
import { DialogueRole } from '../model/DialogueRole';
import { type Message } from '../model/Message';
import { TutorLevel } from '../model/TutorLevel';
import { TutorScenario } from '../model/TutorScenario';
import { SpeakerApiClient } from '../repository/SpeakerApiClient';
import { AudioQueuePlaybackService } from '../service/AudioQueuePlaybackService';
import { DialogueTurnStreamService } from '../service/DialogueTurnStreamService';
import { SpeechRecorderService } from '../service/SpeechRecorderService';
import { VoiceActivityDetectionService } from '../service/VoiceActivityDetectionService';

export class DialogueChatController {
  private readonly speakerApiClient: SpeakerApiClient;
  private readonly speechRecorderService: SpeechRecorderService;
  private readonly audioQueuePlaybackService: AudioQueuePlaybackService;
  private readonly dialogueTurnStreamService: DialogueTurnStreamService;
  private readonly voiceActivityDetectionService: VoiceActivityDetectionService;
  private readonly messageMapper: MessageMapper;
  private dialogueHistoryMessages: Message[] = [];
  private tutorLevel: TutorLevel = TutorLevel.BEGINNER;
  private tutorScenario: TutorScenario = TutorScenario.FREE_TALK;
  private apiBaseUrl: string;
  private isTutorTurnInFlight = false;
  private onHistoryChanged: (messages: readonly Message[]) => void = () => {};
  private onStatusChanged: (statusText: string) => void = () => {};
  private onTutorBusyChanged: (isTutorBusy: boolean) => void = () => {};
  private onVoiceLevelChanged: (voiceLevel: number) => void = () => {};

  constructor(
    speakerApiClient: SpeakerApiClient,
    speechRecorderService: SpeechRecorderService,
    audioQueuePlaybackService: AudioQueuePlaybackService,
    dialogueTurnStreamService: DialogueTurnStreamService,
    voiceActivityDetectionService: VoiceActivityDetectionService,
    apiBaseUrl: string,
  ) {
    this.speakerApiClient = speakerApiClient;
    this.speechRecorderService = speechRecorderService;
    this.audioQueuePlaybackService = audioQueuePlaybackService;
    this.dialogueTurnStreamService = dialogueTurnStreamService;
    this.voiceActivityDetectionService = voiceActivityDetectionService;
    this.messageMapper = new MessageMapper();
    this.apiBaseUrl = apiBaseUrl;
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

  setTutorLevel(tutorLevel: TutorLevel): void {
    this.tutorLevel = tutorLevel;
  }

  setTutorScenario(tutorScenario: TutorScenario): void {
    this.tutorScenario = tutorScenario;
  }

  async handleHandsFreeTurnedOn(): Promise<void> {
    this.audioQueuePlaybackService.bindQueueDrained(() => {
      this.onTutorBusyChanged(false);
    });
    await this.voiceActivityDetectionService.startMonitoring({
      onUtteranceRecorded: (utteranceAudioBlob: Blob) => {
        void this.handleDetectedUtterance(utteranceAudioBlob);
      },
      onVoiceLevelChanged: (voiceLevel: number) => {
        this.onVoiceLevelChanged(voiceLevel);
      },
    });
  }

  handleHandsFreeTurnedOff(): void {
    void this.voiceActivityDetectionService.stopMonitoring();
  }

  get isVoiceMonitoringActive(): boolean {
    return this.voiceActivityDetectionService.isMonitoringActive;
  }

  clearDialogueHistory(): void {
    this.dialogueTurnStreamService.interruptStreaming();
    this.audioQueuePlaybackService.clearQueuedChunks();
    this.dialogueHistoryMessages = [];
    this.onHistoryChanged(this.dialogueHistoryMessages);
  }

  interruptTutorSpeech(): void {
    this.dialogueTurnStreamService.interruptStreaming();
    this.audioQueuePlaybackService.clearQueuedChunks();
  }

  async handleRecordingStarted(): Promise<void> {
    await this.speechRecorderService.startRecording();
    this.onStatusChanged('Recording... press Stop when done');
  }

  async handleRecordingStopped(): Promise<void> {
    this.onStatusChanged('Transcribing...');
    const recordedAudioBlob = await this.speechRecorderService.stopRecording();
    await this.submitUtteranceAudio(recordedAudioBlob);
  }

  private async handleDetectedUtterance(utteranceAudioBlob: Blob): Promise<void> {
    if (this.isTutorTurnInFlight) {
      this.onStatusChanged('Skipped while tutor was speaking');
      return;
    }
    await this.submitUtteranceAudio(utteranceAudioBlob);
  }

  private async submitUtteranceAudio(utteranceAudioBlob: Blob): Promise<void> {
    this.isTutorTurnInFlight = true;
    this.onTutorBusyChanged(true);
    try {
      this.onStatusChanged('Transcribing...');
      const transcriptionResponseDto: TranscriptionResponseDto =
        await this.speakerApiClient.transcribeRecordedAudio(utteranceAudioBlob, 'user-speech.webm');
      this.appendUserMessageWithTranscription(transcriptionResponseDto.transcribed_text);
      await this.requestTutorTurn();
    } finally {
      this.onTutorBusyChanged(this.audioQueuePlaybackService.isPlaybackActive);
    }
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
}
