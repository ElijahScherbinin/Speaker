export const UTTERANCE_SAMPLE_RATE = 16000;

export function concatenateAudioFrames(audioFrames: Float32Array[]): Float32Array {
  let totalSampleCount = 0;
  for (const audioFrame of audioFrames) {
    totalSampleCount += audioFrame.length;
  }
  const concatenatedSamples = new Float32Array(totalSampleCount);
  let sampleOffset = 0;
  for (const audioFrame of audioFrames) {
    concatenatedSamples.set(audioFrame, sampleOffset);
    sampleOffset += audioFrame.length;
  }
  return concatenatedSamples;
}

export function resampleAudioSamples(
  sourceSamples: Float32Array,
  sourceSampleRate: number,
  targetSampleRate: number,
): Float32Array {
  if (sourceSamples.length === 0 || sourceSampleRate === targetSampleRate) {
    return sourceSamples;
  }
  const resamplingRatio = sourceSampleRate / targetSampleRate;
  const outputSampleCount = Math.floor(sourceSamples.length / resamplingRatio);
  const resampledSamples = new Float32Array(outputSampleCount);
  for (let outputIndex = 0; outputIndex < outputSampleCount; outputIndex += 1) {
    const windowStart = outputIndex * resamplingRatio;
    const windowEnd = Math.min((outputIndex + 1) * resamplingRatio, sourceSamples.length);
    let windowSampleSum = 0;
    let windowSampleCount = 0;
    for (let sourceIndex = Math.floor(windowStart); sourceIndex < windowEnd; sourceIndex += 1) {
      windowSampleSum += sourceSamples[sourceIndex] ?? 0;
      windowSampleCount += 1;
    }
    resampledSamples[outputIndex] = windowSampleCount > 0 ? windowSampleSum / windowSampleCount : 0;
  }
  return resampledSamples;
}

export function encodePcm16ToWav(
  sourceSamples: Float32Array,
  sourceSampleRate: number,
): ArrayBuffer {
  const pcmBytesPerSample = 2;
  const wavHeaderByteLength = 44;
  const wavBuffer = new ArrayBuffer(wavHeaderByteLength + sourceSamples.length * pcmBytesPerSample);
  const wavView = new DataView(wavBuffer);
  writeWavHeader(wavView, sourceSamples.length, sourceSampleRate);
  for (let sampleIndex = 0; sampleIndex < sourceSamples.length; sampleIndex += 1) {
    wavView.setInt16(
      wavHeaderByteLength + sampleIndex * pcmBytesPerSample,
      convertSampleToPcm16(sourceSamples[sampleIndex] ?? 0),
      true,
    );
  }
  return wavBuffer;
}

function writeWavHeader(wavView: DataView, sampleCount: number, sampleRate: number): void {
  const pcmBytesPerSample = 2;
  const wavHeaderByteLength = 44;
  const dataByteLength = sampleCount * pcmBytesPerSample;
  const fileByteLength = wavHeaderByteLength + dataByteLength;
  writeAsciiString(wavView, 0, 'RIFF');
  wavView.setUint32(4, fileByteLength - 8, true);
  writeAsciiString(wavView, 8, 'WAVE');
  writeAsciiString(wavView, 12, 'fmt ');
  wavView.setUint32(16, 16, true);
  wavView.setUint16(20, 1, true);
  wavView.setUint16(22, 1, true);
  wavView.setUint32(24, sampleRate, true);
  wavView.setUint32(28, sampleRate * pcmBytesPerSample, true);
  wavView.setUint16(32, pcmBytesPerSample, true);
  wavView.setUint16(34, 16, true);
  writeAsciiString(wavView, 36, 'data');
  wavView.setUint32(40, dataByteLength, true);
}

function writeAsciiString(wavView: DataView, byteOffset: number, asciiText: string): void {
  for (let characterIndex = 0; characterIndex < asciiText.length; characterIndex += 1) {
    wavView.setUint8(byteOffset + characterIndex, asciiText.charCodeAt(characterIndex));
  }
}

function convertSampleToPcm16(sampleValue: number): number {
  const clampedSample = Math.max(-1, Math.min(1, sampleValue));
  const scaledSample = clampedSample < 0 ? clampedSample * 32768 : clampedSample * 32767;
  return Math.round(scaledSample);
}
