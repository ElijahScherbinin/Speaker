import { computeAudioFrameRms, smoothVoiceLevel } from '../utils/SilenceDetectorUtils';
import {
  concatenateAudioFrames,
  encodePcm16ToWav,
  resampleAudioSamples,
  UTTERANCE_SAMPLE_RATE,
} from '../utils/WavAudioUtils';

const DEFAULT_SILENCE_DURATION_MS = 1200;
const DEFAULT_VOICE_LEVEL_THRESHOLD = 0.02;
const DEFAULT_MAX_UTTERANCE_DURATION_MS = 30000;
const WAV_MIME_TYPE = 'audio/wav';

export interface VoiceActivityDetectionHandlers {
  onUtteranceRecorded: (utteranceAudioBlob: Blob) => void;
  onVoiceLevelChanged: (voiceLevel: number) => void;
  onUtteranceLimitReached: () => void;
}

export class VoiceActivityDetectionService {
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private audioWorkletModuleUrl: string | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private monitoringNode: AudioWorkletNode | null = null;
  private utteranceRecordedAudioFrames: Float32Array[] = [];
  private smoothedVoiceLevel = 0;
  private isVoiceDetected = false;
  private lastVoiceTimestamp = 0;
  private isMonitoringLoopStarted = false;
  private isUtteranceDetectionPaused = false;
  private isFinalizationInFlight = false;
  private readonly silenceDurationMs: number;
  private readonly voiceLevelThreshold: number;
  private readonly maxUtteranceDurationMs: number;
  private detectionHandlers: VoiceActivityDetectionHandlers | null = null;

  constructor(
    silenceDurationMs: number = DEFAULT_SILENCE_DURATION_MS,
    voiceLevelThreshold: number = DEFAULT_VOICE_LEVEL_THRESHOLD,
    maxUtteranceDurationMs: number = DEFAULT_MAX_UTTERANCE_DURATION_MS,
  ) {
    this.silenceDurationMs = silenceDurationMs;
    this.voiceLevelThreshold = voiceLevelThreshold;
    this.maxUtteranceDurationMs = maxUtteranceDurationMs;
  }

  get isMonitoringActive(): boolean {
    return this.isMonitoringLoopStarted;
  }

  pauseUtteranceDetection(): void {
    this.isUtteranceDetectionPaused = true;
  }

  resumeUtteranceDetection(): void {
    if (!this.isMonitoringLoopStarted) {
      return;
    }
    this.isUtteranceDetectionPaused = false;
    this.isVoiceDetected = false;
    this.smoothedVoiceLevel = 0;
    this.discardRecordedUtteranceFrames();
  }

  resetUtteranceState(): void {
    this.isVoiceDetected = false;
    this.smoothedVoiceLevel = 0;
    this.lastVoiceTimestamp = 0;
    this.isUtteranceDetectionPaused = false;
    this.discardRecordedUtteranceFrames();
  }

  async startMonitoring(detectionHandlers: VoiceActivityDetectionHandlers): Promise<void> {
    if (this.isMonitoringLoopStarted) {
      return;
    }
    this.detectionHandlers = detectionHandlers;
    this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.audioContext = new AudioContext();
    await this.audioContext.resume();
    this.audioWorkletModuleUrl = this.buildWorkletModuleUrl();
    await this.audioContext.audioWorklet.addModule(this.audioWorkletModuleUrl);
    this.sourceNode = this.audioContext.createMediaStreamSource(this.mediaStream);
    this.monitoringNode = new AudioWorkletNode(this.audioContext, 'voice-level-reporter');
    this.monitoringNode.port.onmessage = (workletMessageEvent: MessageEvent) => {
      this.handleMonitoringFrame(workletMessageEvent.data as Float32Array);
    };
    this.sourceNode.connect(this.monitoringNode);
    this.isMonitoringLoopStarted = true;
  }

  async stopMonitoring(): Promise<void> {
    if (!this.isMonitoringLoopStarted) {
      return;
    }
    this.isMonitoringLoopStarted = false;
    await this.finalizeCurrentUtterance();
    this.detectionHandlers = null;
    this.monitoringNode?.port.close();
    this.monitoringNode?.disconnect();
    this.sourceNode?.disconnect();
    await this.audioContext?.close();
    if (this.audioWorkletModuleUrl !== null) {
      URL.revokeObjectURL(this.audioWorkletModuleUrl);
      this.audioWorkletModuleUrl = null;
    }
    this.releaseMicrophone();
  }

  private handleMonitoringFrame(frameSamples: Float32Array): void {
    if (!this.isMonitoringLoopStarted || this.detectionHandlers === null) {
      return;
    }
    const frameRms = computeAudioFrameRms(frameSamples);
    this.smoothedVoiceLevel = smoothVoiceLevel(this.smoothedVoiceLevel, frameRms);
    this.detectionHandlers.onVoiceLevelChanged(this.smoothedVoiceLevel);
    if (this.isUtteranceDetectionPaused) {
      return;
    }
    const currentTimestamp = Date.now();
    if (this.smoothedVoiceLevel >= this.voiceLevelThreshold) {
      this.isVoiceDetected = true;
      this.lastVoiceTimestamp = currentTimestamp;
    }
    if (!this.isVoiceDetected) {
      return;
    }
    this.utteranceRecordedAudioFrames.push(frameSamples);
    if (this.hasReachedUtteranceSampleLimit()) {
      this.detectionHandlers.onUtteranceLimitReached();
      void this.finalizeCurrentUtterance();
      return;
    }
    if (currentTimestamp - this.lastVoiceTimestamp >= this.silenceDurationMs) {
      void this.finalizeCurrentUtterance();
    }
  }

  private async finalizeCurrentUtterance(): Promise<void> {
    if (this.isFinalizationInFlight) {
      return;
    }
    this.isFinalizationInFlight = true;
    try {
      this.isVoiceDetected = false;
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
      if (
        utteranceAudioBlob.size > 0 &&
        this.detectionHandlers !== null &&
        !this.isUtteranceDetectionPaused
      ) {
        this.detectionHandlers.onUtteranceRecorded(utteranceAudioBlob);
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
