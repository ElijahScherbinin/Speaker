import { describe, expect, it } from 'vitest';

import { concatenateAudioFrames, encodePcm16ToWav, resampleAudioSamples } from './WavAudioUtils';

describe('concatenateAudioFrames', () => {
  it('joins frames in order into one array', () => {
    const result = concatenateAudioFrames([new Float32Array([1, 2]), new Float32Array([3])]);
    expect(Array.from(result)).toEqual([1, 2, 3]);
  });

  it('returns empty array for no frames', () => {
    expect(concatenateAudioFrames([]).length).toBe(0);
  });
});

describe('resampleAudioSamples', () => {
  it('averages source windows when downsampling 3:1', () => {
    const result = resampleAudioSamples(new Float32Array([0, 0, 9, 0, 0, 9]), 48000, 16000);
    expect(Array.from(result)).toEqual([3, 3]);
  });

  it('returns source samples when rates match', () => {
    const result = resampleAudioSamples(new Float32Array([1, -1]), 16000, 16000);
    expect(Array.from(result)).toEqual([1, -1]);
  });

  it('returns empty result for empty samples', () => {
    expect(resampleAudioSamples(new Float32Array([]), 48000, 16000).length).toBe(0);
  });
});

describe('encodePcm16ToWav', () => {
  it('writes a mono 16-bit wav header', () => {
    const wavBytes = encodePcm16ToWav(new Float32Array([0, 0]), 16000);
    const wavView = new DataView(wavBytes);
    expect(wavBytes.byteLength).toBe(48);
    expect(
      String.fromCharCode(
        wavView.getUint8(0),
        wavView.getUint8(1),
        wavView.getUint8(2),
        wavView.getUint8(3),
      ),
    ).toBe('RIFF');
    expect(wavView.getUint16(22, true)).toBe(1);
    expect(wavView.getUint32(24, true)).toBe(16000);
    expect(wavView.getUint16(34, true)).toBe(16);
    expect(wavView.getUint32(40, true)).toBe(4);
  });

  it('clamps samples into pcm16 range', () => {
    const wavBytes = encodePcm16ToWav(new Float32Array([1, -1, 0]), 16000);
    const wavView = new DataView(wavBytes);
    expect(wavView.getInt16(44, true)).toBe(32767);
    expect(wavView.getInt16(46, true)).toBe(-32768);
    expect(wavView.getInt16(48, true)).toBe(0);
  });
});
