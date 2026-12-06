import { afterEach, describe, expect, it, vi } from 'vitest';

import { RealtimeTranscriptionStreamService } from './RealtimeTranscriptionStreamService';

const WEB_SOCKET_OPEN_STATE = 1;
const WEB_SOCKET_CLOSED_STATE = 3;

class FakeRealtimeWebSocket {
  static readonly OPEN = WEB_SOCKET_OPEN_STATE;
  static lastCreatedSocket: FakeRealtimeWebSocket | null = null;

  readonly sentPayloadTexts: string[] = [];
  readyState = WEB_SOCKET_OPEN_STATE;
  onmessage: ((messageEvent: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;

  constructor() {
    FakeRealtimeWebSocket.lastCreatedSocket = this;
  }

  addEventListener(): void {
    return;
  }

  send(payloadText: string): void {
    this.sentPayloadTexts.push(payloadText);
  }

  close(): void {
    this.readyState = WEB_SOCKET_CLOSED_STATE;
    this.onclose?.();
  }
}

describe('RealtimeTranscriptionStreamService.appendRecordedFrame', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    FakeRealtimeWebSocket.lastCreatedSocket = null;
  });

  it('resamples a 48 kHz frame to 24 kHz before appending pcm16 bytes', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', FakeRealtimeWebSocket);
    const streamService = new RealtimeTranscriptionStreamService();
    await streamService.startStream('http://localhost:8000', {
      onPartialTranscript: () => undefined,
      onFinalTranscript: () => undefined,
      onStreamError: () => undefined,
    });

    streamService.appendRecordedFrame(new Float32Array([1, 1, 1, 1, 1, 1]), 48000);
    vi.advanceTimersByTime(250);

    const fakeSocket = FakeRealtimeWebSocket.lastCreatedSocket;
    expect(fakeSocket?.sentPayloadTexts).toHaveLength(1);
    const appendPayload = JSON.parse(fakeSocket?.sentPayloadTexts[0] ?? '{}') as {
      audio: string;
    };
    const pcmByteValues = Array.from(atob(appendPayload.audio)).map((character) =>
      character.charCodeAt(0),
    );
    expect(pcmByteValues).toEqual([255, 127, 255, 127, 255, 127]);
  });
});
