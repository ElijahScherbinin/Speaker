import json
import re

from app.config.ApplicationConfig import ApplicationConfig
from app.dto.CorrectionAnalysisRequestDto import CorrectionAnalysisRequestDto
from app.dto.CorrectionReportDto import CorrectionReportDto
from app.mapper.CorrectionMapper import CorrectionMapper
from app.model.Correction import Correction
from app.model.DialogueRole import DialogueRole
from app.model.Message import Message
from app.model.TutorLevel import TutorLevel
from app.repository.ChatCompletionRepository import ChatCompletionRepository

CORRECTION_ANALYSIS_MAX_ATTEMPTS: int = 2


class CorrectionAnalysisService:
    def __init__(
        self,
        chat_completion_repository: ChatCompletionRepository,
        application_config: ApplicationConfig,
        correction_mapper: CorrectionMapper,
    ) -> None:
        self._chat_completion_repository = chat_completion_repository
        self._application_config = application_config
        self._correction_mapper = correction_mapper

    async def analyze_student_utterance(
        self, correction_analysis_request_dto: CorrectionAnalysisRequestDto
    ) -> CorrectionReportDto:
        corrections = await self._collect_corrections_with_retry(
            correction_analysis_request_dto.user_text,
            correction_analysis_request_dto.tutor_level,
        )
        return CorrectionReportDto(corrections=self._correction_mapper.to_dto_list(corrections))

    async def _collect_corrections_with_retry(
        self, user_text: str, tutor_level: TutorLevel
    ) -> list[Correction]:
        parsed_corrections: list[Correction] = []
        for _attempt_index in range(CORRECTION_ANALYSIS_MAX_ATTEMPTS):
            llm_analysis_payloads = await self._request_llm_analysis_payloads(
                user_text, tutor_level
            )
            if llm_analysis_payloads is None:
                continue
            parsed_corrections = self._correction_mapper.to_domain_list_from_llm_payload(
                llm_analysis_payloads
            )
            break
        return parsed_corrections

    async def _request_llm_analysis_payloads(
        self, user_text: str, tutor_level: TutorLevel
    ) -> object | None:
        raw_reply_text = await self._chat_completion_repository.complete_chat(
            system_prompt=self._build_analysis_prompt(tutor_level),
            dialogue_messages=[
                Message(role=DialogueRole.USER, text=user_text),
            ],
            llm_model=self._application_config.llm_model,
            llm_temperature=0.0,
        )
        return self._extract_json_array_payload(raw_reply_text)

    def _build_analysis_prompt(self, tutor_level: TutorLevel) -> str:
        return (
            "You are an English grammar checker. Analyze the student utterance for grammar, "
            "vocabulary and collocation mistakes appropriate for the "
            f"{tutor_level.value} level. Reply ONLY with a JSON array, no prose and no "
            "markdown fences. Each element must be an object with keys: original_fragment "
            "(exact substring of the utterance), corrected_text, explanation_text (one short "
            "sentence in English), category (one of: grammar, vocabulary, collocation). "
            "If there are no mistakes reply with []."
        )

    def _extract_json_array_payload(self, raw_reply_text: str) -> object | None:
        fenced_match = re.search(r"\[.*\]", raw_reply_text, re.DOTALL)
        if fenced_match is None:
            return None
        try:
            parsed_payload: object = json.loads(fenced_match.group(0))
            return parsed_payload
        except json.JSONDecodeError:
            return None
