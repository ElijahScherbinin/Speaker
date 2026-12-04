export class AudioQueuePlaybackService {
  private readonly audioElement: HTMLAudioElement;
  private ttsQueuePendingItems: string[] = [];
  private isPlaybackBusy = false;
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
      this.isPlaybackBusy = false;
      this.onQueueDrained();
    }
  }

  private async playQueuedChunks(): Promise<void> {
    this.isPlaybackBusy = true;
    while (this.ttsQueuePendingItems.length > 0) {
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
      const onEnded = () => {
        this.audioElement.removeEventListener('ended', onEnded);
        this.audioElement.removeEventListener('error', onError);
        resolve();
      };
      const onError = () => {
        this.audioElement.removeEventListener('ended', onEnded);
        this.audioElement.removeEventListener('error', onError);
        resolve();
      };
      this.audioElement.addEventListener('ended', onEnded);
      this.audioElement.addEventListener('error', onError);
      this.audioElement.src = speechChunkUrl;
      void this.audioElement.play();
    });
  }
}
