import { computeAudioFrameRms, smoothVoiceLevel } from '../utils/SilenceDetectorUtils';
import {
  concatenateAudioFrames,
  encodePcm16ToWav,
  resampleAudioSamples,
  UTTERANCE_SAMPLE_RATE,
} from '../utils/WavAudioUtils';

const DEFAULT_MAX_UTTERANCE_DURATION_MS = 60000;
const WAV_MIME_TYPE = 'audio/wav';

export interface SpeechCaptureHandlers {
  onUtteranceRecorded: (utteranceAudioBlob: Blob) => void;
  onVoiceLevelChanged: (voiceLevel: number) => void;
  onUtteranceLimitReached: () => void;
  onRecordingElapsedMs: (elapsedMs: number) => void;
}

export class SpeechCaptureService {
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private audioWorkletModuleUrl: string | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private captureNode: AudioWorkletNode | null = null;
  private utteranceRecordedAudioFrames: Float32Array[] = [];
  private smoothedVoiceLevel = 0;
  private isRecordingActive = false;
  private isRecordingSessionStarted = false;
  private isFinalizationInFlight = false;
  private recordingStartedAtMs = 0;
  private readonly maxUtteranceDurationMs: number;
  private microphoneSensitivityGain = 1;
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

  setMicrophoneSensitivity(sensitivityPercent: number): void {
    this.microphoneSensitivityGain = Math.max(0.1, Math.min(4, sensitivityPercent / 100));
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
    this.recordingStartedAtMs = Date.now();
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
    const amplifiedFrameSamples = this.amplifyAudioFrameSamples(
      frameSamples,
      this.microphoneSensitivityGain,
    );
    const frameRms = computeAudioFrameRms(amplifiedFrameSamples);
    this.smoothedVoiceLevel = smoothVoiceLevel(this.smoothedVoiceLevel, frameRms);
    this.captureHandlers.onVoiceLevelChanged(this.smoothedVoiceLevel);
    if (!this.isRecordingActive) {
      return;
    }
    this.utteranceRecordedAudioFrames.push(amplifiedFrameSamples);
    this.captureHandlers.onRecordingElapsedMs(Date.now() - this.recordingStartedAtMs);
    if (this.hasReachedUtteranceSampleLimit()) {
      this.captureHandlers.onUtteranceLimitReached();
      void this.finalizeCurrentUtterance();
    }
  }

  private amplifyAudioFrameSamples(
    frameSamples: Float32Array,
    sensitivityGain: number,
  ): Float32Array {
    if (sensitivityGain === 1) {
      return frameSamples;
    }
    const amplifiedSamples = new Float32Array(frameSamples.length);
    for (let sampleIndex = 0; sampleIndex < frameSamples.length; sampleIndex += 1) {
      const sourceSample = frameSamples[sampleIndex] ?? 0;
      amplifiedSamples[sampleIndex] = Math.max(-1, Math.min(1, sourceSample * sensitivityGain));
    }
    return amplifiedSamples;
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
      if (recordedAudioFrames.length === 0 || this.audioContext === null) {
        return;
      }
      const sourceSampleRate = this.audioContext.sampleRate;
      const concatenatedSamples = concatenateAudioFrames(recordedAudioFrames);
      const utteranceSamples = resampleAudioSamples(
        concatenatedSamples,
        sourceSampleRate,
        UTTERANCE_SAMPLE_RATE,
      );
      const utteranceWavBuffer = encodePcm16ToWav(utteranceSamples, UTTERANCE_SAMPLE_RATE);
      const utteranceAudioBlob = new Blob([utteranceWavBuffer], { type: WAV_MIME_TYPE });
      if (utteranceAudioBlob.size > 0 && this.captureHandlers !== null) {
        this.captureHandlers.onUtteranceRecorded(utteranceAudioBlob);
      }
    } finally {
      this.isFinalizationInFlight = false;
    }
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
  }
}
