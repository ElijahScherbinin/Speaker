export class AudioQueuePlaybackService {
  private readonly audioElement: HTMLAudioElement;
  private ttsQueuePendingItems: string[] = [];
  private isPlaybackBusy = false;

  constructor() {
    this.audioElement = new Audio();
  }

  get isPlaybackActive(): boolean {
    return this.isPlaybackBusy;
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
    this.isPlaybackBusy = false;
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
