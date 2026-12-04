export class SpeechRecorderService {
  private mediaStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedAudioChunks: Blob[] = [];

  get isRecordingActive(): boolean {
    return this.mediaRecorder !== null && this.mediaRecorder.state === 'recording';
  }

  async startRecording(): Promise<void> {
    if (this.isRecordingActive) {
      return;
    }
    this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.recordedAudioChunks = [];
    this.mediaRecorder = new MediaRecorder(this.mediaStream);
    this.mediaRecorder.ondataavailable = (dataAvailableEvent: BlobEvent) => {
      if (dataAvailableEvent.data.size > 0) {
        this.recordedAudioChunks.push(dataAvailableEvent.data);
      }
    };
    this.mediaRecorder.start();
  }

  async stopRecording(): Promise<Blob> {
    const activeRecorder = this.mediaRecorder;
    if (activeRecorder === null || activeRecorder.state !== 'recording') {
      throw new Error('Recording is not active');
    }
    return await new Promise<Blob>((resolve, reject) => {
      activeRecorder.onstop = () => {
        this.releaseMicrophone();
        const recordedAudioBlob = new Blob(this.recordedAudioChunks, { type: 'audio/webm' });
        this.mediaRecorder = null;
        resolve(recordedAudioBlob);
      };
      activeRecorder.onerror = () => {
        this.releaseMicrophone();
        this.mediaRecorder = null;
        reject(new Error('Recording failed'));
      };
      activeRecorder.stop();
    });
  }

  private releaseMicrophone(): void {
    this.mediaStream?.getTracks().forEach((mediaTrack) => mediaTrack.stop());
    this.mediaStream = null;
  }
}
