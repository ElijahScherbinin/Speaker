export class AudioQueuePlaybackService {
  private readonly audioElement: HTMLAudioElement;
  private ttsQueuePendingItems: string[] = [];
  private isPlaybackBusy = false;
  private resolveCurrentChunkPlayback: (() => void) | null = null;
  private onQueueDrained: () => void = () => {};

  constructor() {
    this.audioElement = new Audio();
  }

  get isPlaybackActive(): boolean {
    return this.isPlaybackBusy;
  }

  bindQueueDrained(onQueueDrained: () => void): void {
    this.onQueueDrained = onQueueDrained;
  }

  enqueueSpeechChunk(speechChunkUrl: string): void {
    this.ttsQueuePendingItems.push(speechChunkUrl);
    if (!this.isPlaybackBusy) {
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
    while (this.ttsQueuePendingItems.length > 0 && this.isPlaybackBusy) {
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
