export const VOICE_LEVEL_EMA_ALPHA = 0.5;
export const METER_FULL_SCALE_RMS = 0.5;

export function computeAudioFrameRms(frameSamples: Float32Array): number {
  if (frameSamples.length === 0) {
    return 0;
  }
  let squaredSampleSum = 0;
  for (const frameSample of frameSamples) {
    squaredSampleSum += frameSample * frameSample;
  }
  return Math.sqrt(squaredSampleSum / frameSamples.length);
}

export function smoothVoiceLevel(previousVoiceLevel: number, frameRms: number): number {
  return VOICE_LEVEL_EMA_ALPHA * frameRms + (1 - VOICE_LEVEL_EMA_ALPHA) * previousVoiceLevel;
}

export function isVoiceFrame(voiceLevel: number, voiceLevelThreshold: number): boolean {
  return voiceLevel >= voiceLevelThreshold;
}
