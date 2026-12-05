class TranscriptionSegment:
    def __init__(self, text: str, no_speech_prob: float, avg_logprob: float) -> None:
        self._text = text
        self._no_speech_prob = no_speech_prob
        self._avg_logprob = avg_logprob

    @property
    def text(self) -> str:
        return self._text

    @property
    def no_speech_prob(self) -> float:
        return self._no_speech_prob

    @property
    def avg_logprob(self) -> float:
        return self._avg_logprob
