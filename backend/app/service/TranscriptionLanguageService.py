from app.model.TranscriptionLanguage import TranscriptionLanguage
from app.model.TranscriptionResult import TranscriptionResult
from app.model.TranscriptionSegment import TranscriptionSegment
from app.utils.TranscriptionTextUtils import is_cyrillic_dominant_text

MAX_ACCEPTABLE_NO_SPEECH_PROB = 0.6
MIN_ACCEPTABLE_AVG_LOGPROB = -1.0


class TranscriptionLanguageService:
    def resolve_transcription_result(
        self,
        transcription_result: TranscriptionResult,
        requested_language: TranscriptionLanguage,
    ) -> str:
        allowed_language_codes = self._obtain_allowed_language_codes(requested_language)
        accepted_segments = self._obtain_accepted_segments(
            transcription_result, allowed_language_codes
        )
        if not accepted_segments:
            return ""
        if self._is_single_language_result(transcription_result, allowed_language_codes):
            return self._join_segment_texts(accepted_segments)
        segment_language_scores = self._build_segment_language_scores(accepted_segments)
        best_language_code = self._obtain_best_language_code(segment_language_scores)
        chosen_segments = self._obtain_segments_for_language_code(
            accepted_segments, best_language_code
        )
        return self._join_segment_texts(chosen_segments)

    def _obtain_accepted_segments(
        self,
        transcription_result: TranscriptionResult,
        allowed_language_codes: set[str],
    ) -> list[TranscriptionSegment]:
        accepted_segments: list[TranscriptionSegment] = []
        for segment in transcription_result.segments:
            if self._is_hallucination_segment(segment):
                continue
            if not self._is_segment_language_allowed(segment.text, allowed_language_codes):
                continue
            accepted_segments.append(segment)
        return accepted_segments

    def _obtain_allowed_language_codes(self, requested_language: TranscriptionLanguage) -> set[str]:
        if requested_language == TranscriptionLanguage.AUTO:
            return {"ru", "en"}
        return {requested_language.value}

    def _is_hallucination_segment(self, segment: TranscriptionSegment) -> bool:
        return (
            segment.no_speech_prob > MAX_ACCEPTABLE_NO_SPEECH_PROB
            or segment.avg_logprob < MIN_ACCEPTABLE_AVG_LOGPROB
        )

    def _is_segment_language_allowed(
        self, segment_text: str, allowed_language_codes: set[str]
    ) -> bool:
        segment_language_code = self._obtain_segment_language_code(segment_text)
        return segment_language_code in allowed_language_codes

    def _obtain_segments_for_language_code(
        self, segments: list[TranscriptionSegment], language_code: str
    ) -> list[TranscriptionSegment]:
        return [
            segment
            for segment in segments
            if self._obtain_segment_language_code(segment.text) == language_code
        ]

    def _build_segment_language_scores(
        self, segments: list[TranscriptionSegment]
    ) -> dict[str, float]:
        segment_language_scores: dict[str, float] = {"ru": 0.0, "en": 0.0}
        for segment in segments:
            language_code = self._obtain_segment_language_code(segment.text)
            segment_language_scores[language_code] = (
                segment_language_scores[language_code] + segment.avg_logprob
            )
        return segment_language_scores

    def _obtain_best_language_code(self, segment_language_scores: dict[str, float]) -> str:
        best_language_code = "en"
        best_language_score = float("-inf")
        for language_code, language_score in segment_language_scores.items():
            if language_score > best_language_score:
                best_language_code = language_code
                best_language_score = language_score
        return best_language_code

    def _obtain_segment_language_code(self, segment_text: str) -> str:
        return "ru" if is_cyrillic_dominant_text(segment_text) else "en"

    def _is_single_language_result(
        self, transcription_result: TranscriptionResult, allowed_language_codes: set[str]
    ) -> bool:
        detected_language = transcription_result.detected_language
        if detected_language is None:
            return False
        return detected_language.split("-")[0] in allowed_language_codes

    def _join_segment_texts(self, segments: list[TranscriptionSegment]) -> str:
        return " ".join(
            segment.text.strip() for segment in segments if segment.text.strip()
        ).strip()
