import { extractSentence, flushRemainingText } from '../utils/SentenceSplitUtils';
import { buildApiErrorMessage } from '../utils/ApiErrorUtils';
import { describeConnectionFailure, isRequestAbortError } from '../utils/RequestTimeoutUtils';

export interface DialogueTurnStreamHandlers {
  onToken: (tokenText: string) => void;
  onSentenceComplete: (sentenceText: string) => void;
  onDone: (fullText: string) => void;
  onError: (errorEvent: unknown) => void;
}

export class DialogueTurnStreamService {
  private streamBuffer = '';
  private fullText = '';
  private isStreamActive = false;
  private streamAbortController: AbortController | null = null;

  get isActive(): boolean {
    return this.isStreamActive;
  }

  async streamDialogueTurn(
    dialogueTurnRequestJson: string,
    apiBaseUrl: string,
    streamHandlers: DialogueTurnStreamHandlers,
  ): Promise<void> {
    this.resetStreamState();
    this.isStreamActive = true;
    this.streamAbortController = new AbortController();
    try {
      const response = await fetch(`${apiBaseUrl}/api/dialogue/turn/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: dialogueTurnRequestJson,
        signal: this.streamAbortController.signal,
      });
      if (!response.ok || response.body === null) {
        const responseBodyText = response.body === null ? '' : await response.text();
        throw new Error(
          buildApiErrorMessage('Dialogue turn stream failed', response.status, responseBodyText),
        );
      }
      await this.consumeStreamEvents(response.body, streamHandlers);
      this.finishStream(streamHandlers);
    } catch (streamError: unknown) {
      if (isRequestAbortError(streamError)) {
        this.finishStream(streamHandlers);
        return;
      }
      streamHandlers.onError(describeConnectionFailure(streamError));
    } finally {
      this.isStreamActive = false;
      this.streamAbortController = null;
    }
  }

  interruptStreaming(): void {
    this.streamAbortController?.abort();
  }

  private resetStreamState(): void {
    this.streamBuffer = '';
    this.fullText = '';
  }

  private async consumeStreamEvents(
    responseStreamBody: ReadableStream<Uint8Array>,
    streamHandlers: DialogueTurnStreamHandlers,
  ): Promise<void> {
    const streamReader = responseStreamBody.getReader();
    const streamDecoder = new TextDecoder();
    let sseText = '';
    for (;;) {
      const { done, value } = await streamReader.read();
      if (done) {
        break;
      }
      sseText += streamDecoder.decode(value, { stream: true });
      sseText = this.dispatchCompleteEvents(sseText, streamHandlers);
    }
    sseText += streamDecoder.decode();
    this.dispatchCompleteEvents(sseText, streamHandlers);
  }

  private dispatchCompleteEvents(
    sseText: string,
    streamHandlers: DialogueTurnStreamHandlers,
  ): string {
    let parsedPosition = 0;
    for (;;) {
      const eventEndIndex = sseText.indexOf('\n\n', parsedPosition);
      if (eventEndIndex === -1) {
        break;
      }
      const eventBlock = sseText.slice(parsedPosition, eventEndIndex);
      parsedPosition = eventEndIndex + 2;
      this.dispatchSingleEvent(eventBlock, streamHandlers);
    }
    return sseText.slice(parsedPosition);
  }

  private dispatchSingleEvent(
    eventBlock: string,
    streamHandlers: DialogueTurnStreamHandlers,
  ): void {
    let eventName = '';
    let eventData = '';
    for (const eventLine of eventBlock.split('\n')) {
      if (eventLine.startsWith('event:')) {
        eventName = eventLine.slice('event:'.length).trim();
      } else if (eventLine.startsWith('data:')) {
        eventData = eventLine.slice('data:'.length).trim();
      }
    }
    if (eventName === 'token') {
      const tokenText: string = JSON.parse(eventData) as string;
      this.fullText += tokenText;
      streamHandlers.onToken(tokenText);
      const splitResult = extractSentence(this.streamBuffer + tokenText);
      this.streamBuffer = splitResult.remainingText;
      if (splitResult.sentence !== null) {
        streamHandlers.onSentenceComplete(splitResult.sentence);
      }
    } else if (eventName === 'done') {
      const finalSentence = flushRemainingText(this.streamBuffer);
      this.streamBuffer = '';
      if (finalSentence.length > 0) {
        streamHandlers.onSentenceComplete(finalSentence);
      }
    }
  }

  private finishStream(streamHandlers: DialogueTurnStreamHandlers): void {
    const finalSentence = flushRemainingText(this.streamBuffer);
    this.streamBuffer = '';
    if (finalSentence.length > 0) {
      streamHandlers.onSentenceComplete(finalSentence);
    }
    streamHandlers.onDone(this.fullText);
  }
}
