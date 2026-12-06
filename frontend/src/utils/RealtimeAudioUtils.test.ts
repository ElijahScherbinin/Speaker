import { describe, expect, it } from 'vitest';

import {
  buildAppendEventPayload,
  convertFloatFramesToPcmBytes,
  encodePcm16ToBase64,
  extractTranscribedText,
  splitPcmIntoStreamChunks,
  stripWavHeader,
} from './RealtimeAudioUtils';

describe('encodePcm16ToBase64', () => {
  it('encodes bytes into base64 text', () => {
    expect(encodePcm16ToBase64(new Uint8Array([1, 2, 3, 4]))).toBe(
      btoa(String.fromCharCode(1, 2, 3, 4)),
    );
  });

  it('encodes an empty array into an empty string', () => {
    expect(encodePcm16ToBase64(new Uint8Array([]))).toBe('');
  });
});

describe('convertFloatFramesToPcmBytes', () => {
  it('converts every float sample into a pcm16 sample without changing the sample count', () => {
    const pcmBytes = convertFloatFramesToPcmBytes(new Float32Array([-1, 0, 1]));

    expect(Array.from(pcmBytes)).toEqual([0, 128, 0, 0, 255, 127]);
  });
});

describe('stripWavHeader', () => {
  it('removes the wav header and keeps pcm data', () => {
    const wavBytes = new Uint8Array(47);
    const markerText = 'data';
    for (let markerIndex = 0; markerIndex < markerText.length; markerIndex += 1) {
      wavBytes[36 + markerIndex] = markerText.charCodeAt(markerIndex);
    }
    wavBytes[44] = 9;
    wavBytes[45] = 8;
    wavBytes[46] = 7;

    const strippedBytes = stripWavHeader(wavBytes);

    expect(Array.from(strippedBytes)).toEqual([9, 8, 7]);
  });

  it('returns raw bytes when there is no data marker', () => {
    const rawBytes = new Uint8Array([5, 6, 7]);
    expect(Array.from(stripWavHeader(rawBytes))).toEqual([5, 6, 7]);
  });
});

describe('splitPcmIntoStreamChunks', () => {
  it('splits bytes into equal stream chunks', () => {
    const pcmBytes = new Uint8Array(6400 * 2 + 10);
    const streamChunks = splitPcmIntoStreamChunks(pcmBytes);
    expect(streamChunks).toHaveLength(3);
    expect(streamChunks[0]?.length).toBe(6400);
    expect(streamChunks[2]?.length).toBe(10);
  });
});

describe('buildAppendEventPayload', () => {
  it('builds a realtime append event with base64 audio', () => {
    const payload = buildAppendEventPayload(new Uint8Array([250, 250]));
    const parsedPayload = JSON.parse(payload) as { type: string; audio: string };
    expect(parsedPayload.type).toBe('input_audio_buffer.append');
    expect(parsedPayload.audio).toBe(btoa(String.fromCharCode(250, 250)));
  });
});

describe('extractTranscribedText', () => {
  it('extracts the transcript from a completed transcription event', () => {
    const eventPayload = JSON.stringify({
      type: 'conversation.item.input_audio_transcription.completed',
      transcript: 'Hello tutor',
    });
    expect(extractTranscribedText(eventPayload)).toBe('Hello tutor');
  });

  it('returns null for unrelated events', () => {
    expect(extractTranscribedText(JSON.stringify({ type: 'session.created' }))).toBeNull();
  });

  it('returns null for malformed json', () => {
    expect(extractTranscribedText('not-json')).toBeNull();
  });
});
