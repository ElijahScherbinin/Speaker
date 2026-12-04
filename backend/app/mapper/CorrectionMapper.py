from app.dto.CorrectionDto import CorrectionDto
from app.model.Correction import Correction
from app.model.CorrectionCategory import CorrectionCategory


class CorrectionMapper:
    def to_domain(self, correction_dto: CorrectionDto) -> Correction:
        return Correction(
            original_fragment=correction_dto.original_fragment,
            corrected_text=correction_dto.corrected_text,
            explanation_text=correction_dto.explanation_text,
            correction_category=correction_dto.correction_category,
        )

    def to_domain_list(self, correction_dtos: list[CorrectionDto]) -> list[Correction]:
        return [self.to_domain(correction_dto) for correction_dto in correction_dtos]

    def to_dto(self, correction: Correction) -> CorrectionDto:
        return CorrectionDto(
            original_fragment=correction.original_fragment,
            corrected_text=correction.corrected_text,
            explanation_text=correction.explanation_text,
            correction_category=correction.correction_category,
        )

    def to_dto_list(self, corrections: list[Correction]) -> list[CorrectionDto]:
        return [self.to_dto(correction) for correction in corrections]

    def to_domain_from_llm_payload(self, llm_correction_payload: object) -> Correction | None:
        if not isinstance(llm_correction_payload, dict):
            return None
        original_fragment = llm_correction_payload.get("original_fragment")
        corrected_text = llm_correction_payload.get("corrected_text")
        explanation_text = llm_correction_payload.get("explanation_text")
        category_value = llm_correction_payload.get("category")
        if not isinstance(original_fragment, str) or not original_fragment.strip():
            return None
        if not isinstance(corrected_text, str) or not corrected_text.strip():
            return None
        explanation = explanation_text if isinstance(explanation_text, str) else ""
        category = self._parse_correction_category(category_value)
        return Correction(
            original_fragment=original_fragment,
            corrected_text=corrected_text,
            explanation_text=explanation,
            correction_category=category,
        )

    def to_domain_list_from_llm_payload(self, llm_payload: object) -> list[Correction]:
        if not isinstance(llm_payload, list):
            return []
        parsed_corrections = [
            self.to_domain_from_llm_payload(correction_payload)
            for correction_payload in llm_payload
        ]
        return [
            parsed_correction
            for parsed_correction in parsed_corrections
            if parsed_correction is not None
        ]

    def _parse_correction_category(self, category_value: object) -> CorrectionCategory:
        if isinstance(category_value, str):
            try:
                return CorrectionCategory(category_value.lower())
            except ValueError:
                return CorrectionCategory.GRAMMAR
        return CorrectionCategory.GRAMMAR
