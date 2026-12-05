export class AudioQueuePlaybackService {
  private readonly audioElement: HTMLAudioElement;
  private ttsQueuePendingItems: string[] = [];
  private isPlaybackBusy = false;
  private isMutedState = false;
  private resolveCurrentChunkPlayback: (() => void) | null = null;
  private onQueueDrained: () => void = () => {};
  private onPlaybackStarted: () => void = () => {};

  constructor() {
    this.audioElement = new Audio();
  }

  get isPlaybackActive(): boolean {
    return this.isPlaybackBusy;
  }

  get isMuted(): boolean {
    return this.isMutedState;
  }

  bindQueueDrained(onQueueDrained: () => void): void {
    this.onQueueDrained = onQueueDrained;
  }

  bindPlaybackStarted(onPlaybackStarted: () => void): void {
    this.onPlaybackStarted = onPlaybackStarted;
  }

  setMuted(newIsMuted: boolean): void {
    this.isMutedState = newIsMuted;
    if (this.isMutedState) {
      this.clearQueuedChunks();
    }
  }

  enqueueSpeechChunk(speechChunkUrl: string): void {
    if (this.isMutedState) {
      return;
    }
    this.ttsQueuePendingItems.push(speechChunkUrl);
    if (!this.isPlaybackBusy) {
      this.onPlaybackStarted();
      void this.playQueuedChunks();
    }
  }

  clearQueuedChunks(): void {
    this.ttsQueuePendingItems = [];
    this.audioElement.pause();
    if (this.isPlaybackBusy) {
      this.resolveCurrentChunkPlayback?.();
      this.resolveCurrentChunkPlayback = null;
      this.isPlaybackBusy = false;
      this.onQueueDrained();
    }
  }

  private async playQueuedChunks(): Promise<void> {
    this.isPlaybackBusy = true;
    while (this.ttsQueuePendingItems.length > 0 && this.isPlaybackBusy && !this.isMutedState) {
      const speechChunkUrl = this.ttsQueuePendingItems.shift();
      if (speechChunkUrl === undefined) {
        continue;
      }
      await this.playSingleChunk(speechChunkUrl);
    }
    this.isPlaybackBusy = false;
    this.onQueueDrained();
  }

  private playSingleChunk(speechChunkUrl: string): Promise<void> {
    return new Promise((resolve) => {
      const detachPlaybackListeners = () => {
        this.audioElement.removeEventListener('ended', onEnded);
        this.audioElement.removeEventListener('error', onError);
        this.resolveCurrentChunkPlayback = null;
      };
      const onEnded = () => {
        detachPlaybackListeners();
        resolve();
      };
      const onError = () => {
        detachPlaybackListeners();
        resolve();
      };
      this.audioElement.addEventListener('ended', onEnded);
      this.audioElement.addEventListener('error', onError);
      this.resolveCurrentChunkPlayback = resolve;
      this.audioElement.src = speechChunkUrl;
      this.audioElement.play().catch(() => undefined);
    });
  }
}
