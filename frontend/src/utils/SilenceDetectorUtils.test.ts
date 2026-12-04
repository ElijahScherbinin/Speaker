import { describe, expect, it } from 'vitest';

import {
  computeAudioFrameRms,
  isVoiceFrame,
  smoothVoiceLevel,
  VOICE_LEVEL_EMA_ALPHA,
} from './SilenceDetectorUtils';

describe('computeAudioFrameRms', () => {
  it('returns zero for a silent frame', () => {
    expect(computeAudioFrameRms(new Float32Array(256))).toBe(0);
  });

  it('returns the amplitude for a constant frame', () => {
    const constantSamples = new Float32Array(256).fill(0.5);
    expect(computeAudioFrameRms(constantSamples)).toBeCloseTo(0.5);
  });

  it('returns amplitude over square root of two for a sine frame', () => {
    const sineSamples = new Float32Array(256);
    for (let sampleIndex = 0; sampleIndex < sineSamples.length; sampleIndex += 1) {
      sineSamples[sampleIndex] = Math.sin((2 * Math.PI * sampleIndex) / 16);
    }
    expect(computeAudioFrameRms(sineSamples)).toBeCloseTo(Math.SQRT1_2, 2);
  });

  it('returns zero for an empty frame', () => {
    expect(computeAudioFrameRms(new Float32Array(0))).toBe(0);
  });
});

describe('smoothVoiceLevel', () => {
  it('moves the level toward the frame rms by the smoothing factor', () => {
    expect(smoothVoiceLevel(0, 1)).toBeCloseTo(VOICE_LEVEL_EMA_ALPHA);
    expect(smoothVoiceLevel(1, 0)).toBeCloseTo(1 - VOICE_LEVEL_EMA_ALPHA);
  });

  it('converges to a sustained frame rms', () => {
    let smoothedVoiceLevel = 0;
    for (let frameIndex = 0; frameIndex < 30; frameIndex += 1) {
      smoothedVoiceLevel = smoothVoiceLevel(smoothedVoiceLevel, 0.2);
    }
    expect(smoothedVoiceLevel).toBeCloseTo(0.2, 2);
  });
});

describe('isVoiceFrame', () => {
  it('counts a level above the threshold as voice', () => {
    expect(isVoiceFrame(0.03, 0.02)).toBe(true);
  });

  it('counts a level below the threshold as silence', () => {
    expect(isVoiceFrame(0.01, 0.02)).toBe(false);
  });

  it('counts the boundary level as voice', () => {
    expect(isVoiceFrame(0.02, 0.02)).toBe(true);
  });
});
