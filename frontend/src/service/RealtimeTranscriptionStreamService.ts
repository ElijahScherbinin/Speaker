import {
  buildAppendEventPayload,
  convertFloatFramesToPcmBytes,
  extractTranscribedText,
  PCM_SAMPLE_RATE,
} from '../utils/RealtimeAudioUtils';
import { resampleAudioSamples } from '../utils/WavAudioUtils';

const STREAM_CHUNK_SEND_INTERVAL_MS = 250;

export interface RealtimeTranscriptionHandlers {
  onPartialTranscript: (partialTranscriptText: string) => void;
  onFinalTranscript: (finalTranscriptText: string) => void;
  onStreamError: (streamError: Error) => void;
}

export class RealtimeTranscriptionStreamService {
  private webSocket: WebSocket | null = null;
  private pendingPcmChunks: Uint8Array[] = [];
  private streamSendTimer: ReturnType<typeof setInterval> | null = null;
  private lastFinalTranscriptText = '';
  private streamHandlers: RealtimeTranscriptionHandlers | null = null;

  async startStream(
    apiBaseUrl: string,
    streamHandlers: RealtimeTranscriptionHandlers,
  ): Promise<void> {
    this.streamHandlers = streamHandlers;
    this.lastFinalTranscriptText = '';
    this.pendingPcmChunks = [];
    const websocketUrl = `${toWebSocketBaseUrl(apiBaseUrl)}/api/dialogue/transcribe-stream`;
    this.webSocket = new WebSocket(websocketUrl);
    this.webSocket.onmessage = (websocketMessageEvent: MessageEvent) => {
      this.handleRealtimeEvent(String(websocketMessageEvent.data));
    };
    this.webSocket.onerror = () => {
      streamHandlers.onStreamError(new Error('Realtime transcription connection failed'));
    };
    await this.waitForSocketOpen();
    this.streamSendTimer = setInterval(() => {
      this.sendPendingChunks();
    }, STREAM_CHUNK_SEND_INTERVAL_MS);
  }

  appendRecordedFrame(frameSamples: Float32Array, sourceSampleRate: number): void {
    const resampledSamples = resampleAudioSamples(frameSamples, sourceSampleRate, PCM_SAMPLE_RATE);
    const pcmChunk = convertFloatFramesToPcmBytes(resampledSamples);
    this.pendingPcmChunks.push(pcmChunk);
  }

  async stopStream(): Promise<void> {
    this.sendPendingChunks();
    if (this.streamSendTimer !== null) {
      clearInterval(this.streamSendTimer);
      this.streamSendTimer = null;
    }
    const activeSocket = this.webSocket;
    this.webSocket = null;
    this.streamHandlers = null;
    if (activeSocket !== null && activeSocket.readyState === WebSocket.OPEN) {
      await new Promise<void>((resolveSocketClose) => {
        activeSocket.onclose = () => resolveSocketClose();
        activeSocket.close();
        setTimeout(resolveSocketClose, 1000);
      });
    }
  }

  get lastFinalTranscript(): string {
    return this.lastFinalTranscriptText;
  }

  private waitForSocketOpen(): Promise<void> {
    return new Promise((resolveOpen, rejectOpen) => {
      const activeSocket = this.webSocket;
      if (activeSocket === null) {
        rejectOpen(new Error('Realtime socket is not initialized'));
        return;
      }
      if (activeSocket.readyState === WebSocket.OPEN) {
        resolveOpen();
        return;
      }
      const openTimeoutHandle = setTimeout(() => {
        rejectOpen(new Error('Realtime transcription connection timed out'));
      }, 10000);
      activeSocket.addEventListener(
        'open',
        () => {
          clearTimeout(openTimeoutHandle);
          resolveOpen();
        },
        { once: true },
      );
      activeSocket.addEventListener(
        'error',
        () => {
          clearTimeout(openTimeoutHandle);
          rejectOpen(new Error('Realtime transcription connection failed'));
        },
        { once: true },
      );
    });
  }

  private sendPendingChunks(): void {
    const activeSocket = this.webSocket;
    if (activeSocket === null || activeSocket.readyState !== WebSocket.OPEN) {
      return;
    }
    while (this.pendingPcmChunks.length > 0) {
      const pcmChunk = this.pendingPcmChunks.shift();
      if (pcmChunk === undefined) {
        break;
      }
      activeSocket.send(buildAppendEventPayload(pcmChunk));
    }
  }

  private handleRealtimeEvent(realtimeEventPayload: string): void {
    const transcribedText = extractTranscribedText(realtimeEventPayload);
    if (transcribedText === null || this.streamHandlers === null) {
      return;
    }
    this.lastFinalTranscriptText = transcribedText;
    this.streamHandlers.onFinalTranscript(transcribedText);
  }
}

function toWebSocketBaseUrl(apiBaseUrl: string): string {
  if (apiBaseUrl.startsWith('https://')) {
    return `wss://${apiBaseUrl.slice('https://'.length).replace(/\/$/, '')}`;
  }
  return `ws://${apiBaseUrl.replace(/^http:\/\//, '').replace(/\/$/, '')}`;
}
