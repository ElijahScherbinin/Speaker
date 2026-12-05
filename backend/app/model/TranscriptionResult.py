from app.model.TranscriptionSegment import TranscriptionSegment


class TranscriptionResult:
    def __init__(
        self,
        text: str,
        detected_language: str | None,
        segments: list[TranscriptionSegment],
    ) -> None:
        self._text = text
        self._detected_language = detected_language
        self._segments = segments

    @property
    def text(self) -> str:
        return self._text

    @property
    def detected_language(self) -> str | None:
        return self._detected_language

    @property
    def segments(self) -> list[TranscriptionSegment]:
        return self._segments
