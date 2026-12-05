from app.model.TranscriptionLanguage import TranscriptionLanguage
from app.model.TranscriptionResult import TranscriptionResult
from app.model.TranscriptionSegment import TranscriptionSegment
from app.service.TranscriptionLanguageService import TranscriptionLanguageService


def build_transcription_result(
    segments: list[TranscriptionSegment], detected_language: str | None
) -> TranscriptionResult:
    return TranscriptionResult(
        text=" ".join(segment.text for segment in segments).strip(),
        detected_language=detected_language,
        segments=segments,
    )


def build_segment(
    text: str, no_speech_prob: float = 0.01, avg_logprob: float = -0.3
) -> TranscriptionSegment:
    return TranscriptionSegment(text=text, no_speech_prob=no_speech_prob, avg_logprob=avg_logprob)


class TestResolveTranscriptionResult:
    def test_english_only_request_drops_cyrillic_segments(self) -> None:
        service = TranscriptionLanguageService()
        transcription_result = build_transcription_result(
            [
                build_segment(" Hello how are you"),
                build_segment(" Это русский текст", avg_logprob=-0.2),
            ],
            detected_language="en",
        )
        resolved_text = service.resolve_transcription_result(
            transcription_result, TranscriptionLanguage.ENGLISH
        )
        assert resolved_text == "Hello how are you"

    def test_russian_only_request_drops_latin_segments(self) -> None:
        service = TranscriptionLanguageService()
        transcription_result = build_transcription_result(
            [
                build_segment(" Привет как дела", avg_logprob=-0.2),
                build_segment(" some english words"),
            ],
            detected_language="ru",
        )
        resolved_text = service.resolve_transcription_result(
            transcription_result, TranscriptionLanguage.RUSSIAN
        )
        assert resolved_text == "Привет как дела"

    def test_auto_keeps_both_languages_in_original_order(self) -> None:
        service = TranscriptionLanguageService()
        transcription_result = build_transcription_result(
            [
                build_segment(" Это русский текст", avg_logprob=-0.15),
                build_segment(" and some english words", avg_logprob=-0.9),
            ],
            detected_language=None,
        )
        resolved_text = service.resolve_transcription_result(
            transcription_result, TranscriptionLanguage.AUTO
        )
        assert resolved_text == "Это русский текст and some english words"

    def test_auto_drops_hallucination_segments(self) -> None:
        service = TranscriptionLanguageService()
        transcription_result = build_transcription_result(
            [
                build_segment(" Настоящая речь"),
                build_segment(" Wunderwaffe düppel", no_speech_prob=0.95, avg_logprob=-3.0),
            ],
            detected_language="ru",
        )
        resolved_text = service.resolve_transcription_result(
            transcription_result, TranscriptionLanguage.AUTO
        )
        assert resolved_text == "Настоящая речь"

    def test_empty_result_returns_empty_string(self) -> None:
        service = TranscriptionLanguageService()
        transcription_result = build_transcription_result([], detected_language=None)
        resolved_text = service.resolve_transcription_result(
            transcription_result, TranscriptionLanguage.AUTO
        )
        assert resolved_text == ""

    def test_single_language_detection_keeps_all_accepted_segments(self) -> None:
        service = TranscriptionLanguageService()
        transcription_result = build_transcription_result(
            [
                build_segment(" First part"),
                build_segment(" second part"),
            ],
            detected_language="en",
        )
        resolved_text = service.resolve_transcription_result(
            transcription_result, TranscriptionLanguage.AUTO
        )
        assert resolved_text == "First part second part"

    def test_auto_joins_russian_then_english_segments(self) -> None:
        service = TranscriptionLanguageService()
        transcription_result = build_transcription_result(
            [
                build_segment(" Привет", avg_logprob=-0.2),
                build_segment(" Hello friend", avg_logprob=-0.2),
                build_segment(" Как дела", avg_logprob=-0.2),
            ],
            detected_language=None,
        )
        resolved_text = service.resolve_transcription_result(
            transcription_result, TranscriptionLanguage.AUTO
        )
        assert resolved_text == "Привет Hello friend Как дела"
