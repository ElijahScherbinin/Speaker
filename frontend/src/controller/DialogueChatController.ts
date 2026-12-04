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

export class DialogueChatController {
  private readonly speakerApiClient: SpeakerApiClient;
  private readonly speechRecorderService: SpeechRecorderService;
  private readonly audioQueuePlaybackService: AudioQueuePlaybackService;
  private readonly dialogueTurnStreamService: DialogueTurnStreamService;
  private readonly messageMapper: MessageMapper;
  private dialogueHistoryMessages: Message[] = [];
  private tutorLevel: TutorLevel = TutorLevel.BEGINNER;
  private tutorScenario: TutorScenario = TutorScenario.FREE_TALK;
  private apiBaseUrl: string;
  private onHistoryChanged: (messages: readonly Message[]) => void = () => {};
  private onStatusChanged: (statusText: string) => void = () => {};

  constructor(
    speakerApiClient: SpeakerApiClient,
    speechRecorderService: SpeechRecorderService,
    audioQueuePlaybackService: AudioQueuePlaybackService,
    dialogueTurnStreamService: DialogueTurnStreamService,
    apiBaseUrl: string,
  ) {
    this.speakerApiClient = speakerApiClient;
    this.speechRecorderService = speechRecorderService;
    this.audioQueuePlaybackService = audioQueuePlaybackService;
    this.dialogueTurnStreamService = dialogueTurnStreamService;
    this.messageMapper = new MessageMapper();
    this.apiBaseUrl = apiBaseUrl;
  }

  bindHistoryChanged(onHistoryChanged: (messages: readonly Message[]) => void): void {
    this.onHistoryChanged = onHistoryChanged;
  }

  bindStatusChanged(onStatusChanged: (statusText: string) => void): void {
    this.onStatusChanged = onStatusChanged;
  }

  setTutorLevel(tutorLevel: TutorLevel): void {
    this.tutorLevel = tutorLevel;
  }

  setTutorScenario(tutorScenario: TutorScenario): void {
    this.tutorScenario = tutorScenario;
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
    const transcriptionResponseDto: TranscriptionResponseDto =
      await this.speakerApiClient.transcribeRecordedAudio(recordedAudioBlob, 'user-speech.webm');
    const userMessage: Message = {
      role: DialogueRole.USER,
      text: transcriptionResponseDto.transcribed_text,
    };
    this.dialogueHistoryMessages = [...this.dialogueHistoryMessages, userMessage];
    this.onHistoryChanged(this.dialogueHistoryMessages);
    await this.requestTutorTurn();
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

  private obtainLastUserText(): string {
    const lastUserMessage = [...this.dialogueHistoryMessages]
      .reverse()
      .find((message) => message.role === 'user');
    return lastUserMessage?.text ?? '';
  }
}
