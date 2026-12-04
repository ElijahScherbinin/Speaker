import { computeAudioFrameRms, smoothVoiceLevel } from '../utils/SilenceDetectorUtils';

const DEFAULT_SILENCE_DURATION_MS = 1200;
const DEFAULT_VOICE_LEVEL_THRESHOLD = 0.02;
const RECORDING_MIME_TYPE = 'audio/webm';

export interface VoiceActivityDetectionHandlers {
  onUtteranceRecorded: (utteranceAudioBlob: Blob) => void;
  onVoiceLevelChanged: (voiceLevel: number) => void;
}

export class VoiceActivityDetectionService {
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private audioWorkletModuleUrl: string | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private monitoringNode: AudioWorkletNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedAudioChunks: Blob[] = [];
  private smoothedVoiceLevel = 0;
  private isVoiceDetected = false;
  private lastVoiceTimestamp = 0;
  private isMonitoringLoopStarted = false;
  private isUtteranceDetectionPaused = false;
  private isFinalizationInFlight = false;
  private readonly silenceDurationMs: number;
  private readonly voiceLevelThreshold: number;
  private detectionHandlers: VoiceActivityDetectionHandlers | null = null;

  constructor(
    silenceDurationMs: number = DEFAULT_SILENCE_DURATION_MS,
    voiceLevelThreshold: number = DEFAULT_VOICE_LEVEL_THRESHOLD,
  ) {
    this.silenceDurationMs = silenceDurationMs;
    this.voiceLevelThreshold = voiceLevelThreshold;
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
    this.discardRecordedAudioChunks();
  }

  resetUtteranceState(): void {
    this.isVoiceDetected = false;
    this.smoothedVoiceLevel = 0;
    this.lastVoiceTimestamp = 0;
    this.isUtteranceDetectionPaused = false;
    this.discardRecordedAudioChunks();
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
    this.mediaRecorder = this.createActiveRecorder();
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
      return;
    }
    if (!this.isVoiceDetected) {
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
      const activeRecorder = this.mediaRecorder;
      if (activeRecorder === null || activeRecorder.state === 'inactive') {
        return;
      }
      const utteranceAudioBlob = await new Promise<Blob>((resolve) => {
        activeRecorder.onstop = () => {
          resolve(new Blob(this.recordedAudioChunks, { type: RECORDING_MIME_TYPE }));
        };
        activeRecorder.stop();
      });
      this.mediaRecorder = this.createActiveRecorder();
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

  private createActiveRecorder(): MediaRecorder {
    this.recordedAudioChunks = [];
    const utteranceRecorder = new MediaRecorder(this.mediaStream as MediaStream);
    utteranceRecorder.ondataavailable = (dataAvailableEvent: BlobEvent) => {
      if (dataAvailableEvent.data.size > 0) {
        this.recordedAudioChunks.push(dataAvailableEvent.data);
      }
    };
    utteranceRecorder.start();
    return utteranceRecorder;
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

  private discardRecordedAudioChunks(): void {
    this.recordedAudioChunks = [];
  }
}
