const PCM_SAMPLE_RATE = 24000;
const PCM_BYTES_PER_SAMPLE = 2;
const STREAM_CHUNK_SAMPLE_COUNT = 3200;

export function encodePcm16ToBase64(pcmBytes: Uint8Array): string {
  let binaryText = '';
  const byteCount = pcmBytes.length;
  for (let byteIndex = 0; byteIndex < byteCount; byteIndex += 1) {
    binaryText += String.fromCharCode(pcmBytes[byteIndex] ?? 0);
  }
  return btoa(binaryText);
}

export function stripWavHeader(wavBytes: Uint8Array): Uint8Array {
  const firstDataChunkOffset = findDataChunkOffset(wavBytes);
  if (firstDataChunkOffset === null) {
    return wavBytes;
  }
  return wavBytes.subarray(firstDataChunkOffset);
}

export function splitPcmIntoStreamChunks(pcmBytes: Uint8Array): Uint8Array[] {
  const chunkByteLength = STREAM_CHUNK_SAMPLE_COUNT * PCM_BYTES_PER_SAMPLE;
  const streamChunks: Uint8Array[] = [];
  for (let byteOffset = 0; byteOffset < pcmBytes.length; byteOffset += chunkByteLength) {
    streamChunks.push(pcmBytes.subarray(byteOffset, byteOffset + chunkByteLength));
  }
  return streamChunks;
}

export function buildAppendEventPayload(pcmChunk: Uint8Array): string {
  return JSON.stringify({
    type: 'input_audio_buffer.append',
    audio: encodePcm16ToBase64(pcmChunk),
  });
}

export function extractTranscribedText(realtimeEventPayload: string): string | null {
  try {
    const parsedEvent: unknown = JSON.parse(realtimeEventPayload);
    if (parsedEvent !== null && typeof parsedEvent === 'object') {
      const eventType = (parsedEvent as Record<string, unknown>).type;
      if (eventType === 'conversation.item.input_audio_transcription.completed') {
        const transcribedText = (parsedEvent as Record<string, unknown>).transcript;
        if (typeof transcribedText === 'string') {
          return transcribedText;
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function convertFloatFramesToPcmBytes(frameSamples: Float32Array): Uint8Array {
  const pcmBytes = new Uint8Array(frameSamples.length * PCM_BYTES_PER_SAMPLE);
  const pcmView = new DataView(pcmBytes.buffer);
  for (let sampleIndex = 0; sampleIndex < frameSamples.length; sampleIndex += 1) {
    const clampedSample = Math.max(-1, Math.min(1, frameSamples[sampleIndex] ?? 0));
    const scaledSample = Math.round(
      clampedSample < 0 ? clampedSample * 32768 : clampedSample * 32767,
    );
    pcmView.setInt16(sampleIndex * PCM_BYTES_PER_SAMPLE, scaledSample, true);
  }
  return pcmBytes;
}

function findDataChunkOffset(wavBytes: Uint8Array): number | null {
  const searchLimit = Math.min(wavBytes.length - 4, 200);
  for (let byteIndex = 12; byteIndex < searchLimit; byteIndex += 1) {
    if (
      wavBytes[byteIndex] === 0x64 &&
      wavBytes[byteIndex + 1] === 0x61 &&
      wavBytes[byteIndex + 2] === 0x74 &&
      wavBytes[byteIndex + 3] === 0x61
    ) {
      return byteIndex + 8;
    }
  }
  return null;
}

export { PCM_SAMPLE_RATE };
