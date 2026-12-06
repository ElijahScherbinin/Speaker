import { computeAudioFrameRms, smoothVoiceLevel } from '../utils/SilenceDetectorUtils';
import {
  concatenateAudioFrames,
  encodePcm16ToWav,
  resampleAudioSamples,
  UTTERANCE_SAMPLE_RATE,
} from '../utils/WavAudioUtils';

const DEFAULT_MAX_UTTERANCE_DURATION_MS = 30000;
const INTERIM_CHUNK_DURATION_MS = 2000;
const WAV_MIME_TYPE = 'audio/wav';

export interface SpeechCaptureHandlers {
  onUtteranceRecorded: (utteranceAudioBlob: Blob) => void;
  onInterimUtteranceRecorded: (interimAudioBlob: Blob) => void;
  onVoiceLevelChanged: (voiceLevel: number) => void;
  onUtteranceLimitReached: () => void;
  onPcmFrameRecorded: (frameSamples: Float32Array) => void;
}

export class SpeechCaptureService {
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private audioWorkletModuleUrl: string | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private captureNode: AudioWorkletNode | null = null;
  private utteranceRecordedAudioFrames: Float32Array[] = [];
  private interimRecordedAudioFrames: Float32Array[] = [];
  private interimRecordedSampleCount = 0;
  private smoothedVoiceLevel = 0;
  private isRecordingActive = false;
  private isRecordingSessionStarted = false;
  private isFinalizationInFlight = false;
  private readonly maxUtteranceDurationMs: number;
  private captureHandlers: SpeechCaptureHandlers | null = null;

  constructor(maxUtteranceDurationMs: number = DEFAULT_MAX_UTTERANCE_DURATION_MS) {
    this.maxUtteranceDurationMs = maxUtteranceDurationMs;
  }

  get isMonitoringActive(): boolean {
    return this.isRecordingSessionStarted;
  }

  get isRecording(): boolean {
    return this.isRecordingActive;
  }

  get currentVoiceLevel(): number {
    return this.smoothedVoiceLevel;
  }

  get sourceSampleRate(): number {
    return this.audioContext?.sampleRate ?? UTTERANCE_SAMPLE_RATE;
  }

  bindCaptureHandlers(captureHandlers: SpeechCaptureHandlers): void {
    this.captureHandlers = captureHandlers;
  }

  async startRecordingSession(): Promise<void> {
    if (this.isRecordingSessionStarted) {
      return;
    }
    this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.audioContext = new AudioContext();
    await this.audioContext.resume();
    this.audioWorkletModuleUrl = this.buildWorkletModuleUrl();
    await this.audioContext.audioWorklet.addModule(this.audioWorkletModuleUrl);
    this.sourceNode = this.audioContext.createMediaStreamSource(this.mediaStream);
    this.captureNode = new AudioWorkletNode(this.audioContext, 'voice-level-reporter');
    this.captureNode.port.onmessage = (workletMessageEvent: MessageEvent) => {
      this.handleCaptureFrame(workletMessageEvent.data as Float32Array);
    };
    this.sourceNode.connect(this.captureNode);
    this.isRecordingSessionStarted = true;
  }

  startUtteranceRecording(): void {
    if (!this.isRecordingSessionStarted || this.isRecordingActive) {
      return;
    }
    this.discardRecordedUtteranceFrames();
    this.isRecordingActive = true;
  }

  async stopUtteranceRecording(): Promise<void> {
    if (!this.isRecordingActive) {
      return;
    }
    this.isRecordingActive = false;
    await this.finalizeCurrentUtterance();
  }

  cancelUtteranceRecording(): void {
    if (!this.isRecordingActive) {
      return;
    }
    this.isRecordingActive = false;
    this.discardRecordedUtteranceFrames();
  }

  async stopRecordingSession(): Promise<void> {
    if (!this.isRecordingSessionStarted) {
      return;
    }
    this.isRecordingSessionStarted = false;
    this.isRecordingActive = false;
    this.captureHandlers = null;
    this.captureNode?.port.close();
    this.captureNode?.disconnect();
    this.sourceNode?.disconnect();
    await this.audioContext?.close();
    if (this.audioWorkletModuleUrl !== null) {
      URL.revokeObjectURL(this.audioWorkletModuleUrl);
      this.audioWorkletModuleUrl = null;
    }
    this.releaseMicrophone();
  }

  resetUtteranceState(): void {
    this.isRecordingActive = false;
    this.smoothedVoiceLevel = 0;
    this.discardRecordedUtteranceFrames();
  }

  private handleCaptureFrame(frameSamples: Float32Array): void {
    if (!this.isRecordingSessionStarted || this.captureHandlers === null) {
      return;
    }
    const frameRms = computeAudioFrameRms(frameSamples);
    this.smoothedVoiceLevel = smoothVoiceLevel(this.smoothedVoiceLevel, frameRms);
    this.captureHandlers.onVoiceLevelChanged(this.smoothedVoiceLevel);
    if (!this.isRecordingActive) {
      return;
    }
    this.utteranceRecordedAudioFrames.push(frameSamples);
    this.interimRecordedAudioFrames.push(frameSamples);
    this.interimRecordedSampleCount += frameSamples.length;
    this.captureHandlers.onPcmFrameRecorded(frameSamples);
    if (this.hasReachedInterimChunkSampleLimit()) {
      this.finalizeInterimChunk();
    }
    if (this.hasReachedUtteranceSampleLimit()) {
      this.captureHandlers.onUtteranceLimitReached();
      void this.finalizeCurrentUtterance();
    }
  }

  private finalizeInterimChunk(): void {
    const interimAudioFrames = this.interimRecordedAudioFrames;
    this.interimRecordedAudioFrames = [];
    this.interimRecordedSampleCount = 0;
    const interimAudioBlob = this.createRecordedAudioWavBlob(interimAudioFrames);
    if (interimAudioBlob !== null && interimAudioBlob.size > 0 && this.captureHandlers !== null) {
      this.captureHandlers.onInterimUtteranceRecorded(interimAudioBlob);
    }
  }

  private async finalizeCurrentUtterance(): Promise<void> {
    if (this.isFinalizationInFlight) {
      return;
    }
    this.isFinalizationInFlight = true;
    try {
      this.smoothedVoiceLevel = 0;
      const recordedAudioFrames = this.utteranceRecordedAudioFrames;
      this.utteranceRecordedAudioFrames = [];
      const utteranceAudioBlob = this.createRecordedAudioWavBlob(recordedAudioFrames);
      if (
        utteranceAudioBlob !== null &&
        utteranceAudioBlob.size > 0 &&
        this.captureHandlers !== null
      ) {
        this.captureHandlers.onUtteranceRecorded(utteranceAudioBlob);
      }
    } finally {
      this.isFinalizationInFlight = false;
    }
  }

  private createRecordedAudioWavBlob(audioFrames: Float32Array[]): Blob | null {
    if (audioFrames.length === 0 || this.audioContext === null) {
      return null;
    }
    const concatenatedSamples = concatenateAudioFrames(audioFrames);
    const utteranceSamples = resampleAudioSamples(
      concatenatedSamples,
      this.audioContext.sampleRate,
      UTTERANCE_SAMPLE_RATE,
    );
    const utteranceWavBuffer = encodePcm16ToWav(utteranceSamples, UTTERANCE_SAMPLE_RATE);
    return new Blob([utteranceWavBuffer], { type: WAV_MIME_TYPE });
  }

  private hasReachedInterimChunkSampleLimit(): boolean {
    if (this.audioContext === null) {
      return false;
    }
    const maxInterimSampleCount = (INTERIM_CHUNK_DURATION_MS / 1000) * this.audioContext.sampleRate;
    return this.interimRecordedSampleCount >= maxInterimSampleCount;
  }

  private hasReachedUtteranceSampleLimit(): boolean {
    if (this.audioContext === null) {
      return false;
    }
    const maxUtteranceSampleCount =
      (this.maxUtteranceDurationMs / 1000) * this.audioContext.sampleRate;
    let recordedSampleCount = 0;
    for (const recordedAudioFrame of this.utteranceRecordedAudioFrames) {
      recordedSampleCount += recordedAudioFrame.length;
    }
    return recordedSampleCount >= maxUtteranceSampleCount;
  }

  private buildWorkletModuleUrl(): string {
    const workletSourceCode = `
      class VoiceLevelReporter extends AudioWorkletProcessor {
        process(inputList) {
          const channelData = inputList[0][0];
          if (channelData) {
            this.port.postMessage(channelData);
          }
          return true;
        }
      }
      registerProcessor('voice-level-reporter', VoiceLevelReporter);
    `;
    return URL.createObjectURL(new Blob([workletSourceCode], { type: 'application/javascript' }));
  }

  private releaseMicrophone(): void {
    this.mediaStream?.getTracks().forEach((mediaTrack) => mediaTrack.stop());
    this.mediaStream = null;
  }

  private discardRecordedUtteranceFrames(): void {
    this.utteranceRecordedAudioFrames = [];
    this.interimRecordedAudioFrames = [];
    this.interimRecordedSampleCount = 0;
  }
}
