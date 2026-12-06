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
  private interimRecordedAudioFrames: Float32Array[] = [];
  private interimRecordedSampleCount = 0;
  private utteranceRecordedSampleCount = 0;
  private smoothedVoiceLevel = 0;
  private isRecordingActive = false;
  private isRecordingSessionStarted = false;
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
    this.resetRecordedUtteranceState();
    this.isRecordingActive = true;
  }

  stopUtteranceRecording(): void {
    this.isRecordingActive = false;
  }

  cancelUtteranceRecording(): void {
    if (!this.isRecordingActive) {
      return;
    }
    this.isRecordingActive = false;
    this.resetRecordedUtteranceState();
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
    this.resetRecordedUtteranceState();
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
    this.interimRecordedAudioFrames.push(frameSamples);
    this.interimRecordedSampleCount += frameSamples.length;
    this.utteranceRecordedSampleCount += frameSamples.length;
    this.captureHandlers.onPcmFrameRecorded(frameSamples);
    if (this.hasReachedInterimChunkSampleLimit()) {
      this.finalizeInterimChunk();
    }
    if (this.hasReachedUtteranceSampleLimit()) {
      this.captureHandlers.onUtteranceLimitReached();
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
    return this.utteranceRecordedSampleCount >= maxUtteranceSampleCount;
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

  private resetRecordedUtteranceState(): void {
    this.interimRecordedAudioFrames = [];
    this.interimRecordedSampleCount = 0;
    this.utteranceRecordedSampleCount = 0;
  }
}
