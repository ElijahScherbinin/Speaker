from app.dto.CorrectionDto import CorrectionDto
from app.mapper.CorrectionMapper import CorrectionMapper
from app.model.Correction import Correction
from app.model.CorrectionCategory import CorrectionCategory

EXPECTED_ROUNDTRIP_CORRECTION_COUNT: int = 2


def build_correction() -> Correction:
    return Correction(
        original_fragment="I go",
        corrected_text="I went",
        explanation_text="Past tense is required.",
        correction_category=CorrectionCategory.GRAMMAR,
    )


class TestCorrectionMapper:
    def test_to_domain_and_back_preserves_all_fields(self) -> None:
        correction_mapper = CorrectionMapper()
        correction_dto = CorrectionDto(
            original_fragment="advices",
            corrected_text="advice",
            explanation_text="Uncountable noun.",
            correction_category=CorrectionCategory.VOCABULARY,
        )
        correction = correction_mapper.to_domain(correction_dto)
        mapped_back_dto = correction_mapper.to_dto(correction)
        assert mapped_back_dto == correction_dto

    def test_to_domain_list_and_to_dto_list_roundtrip(self) -> None:
        correction_mapper = CorrectionMapper()
        corrections = [build_correction(), build_correction()]
        correction_dtos = correction_mapper.to_dto_list(corrections)
        mapped_back_corrections = correction_mapper.to_domain_list(correction_dtos)
        assert len(mapped_back_corrections) == EXPECTED_ROUNDTRIP_CORRECTION_COUNT
        assert mapped_back_corrections[0].original_fragment == "I go"
        assert mapped_back_corrections[1].correction_category == CorrectionCategory.GRAMMAR

    def test_parses_valid_llm_payload_entry(self) -> None:
        correction_mapper = CorrectionMapper()
        correction = correction_mapper.to_domain_from_llm_payload(
            {
                "original_fragment": "in the morning",
                "corrected_text": "in the evenings",
                "explanation_text": "Time marker mismatch.",
                "category": "collocation",
            }
        )
        assert correction is not None
        assert correction.correction_category == CorrectionCategory.COLLOCATION

    def test_rejects_invalid_llm_payload_entries(self) -> None:
        correction_mapper = CorrectionMapper()
        parsed_corrections = correction_mapper.to_domain_list_from_llm_payload(
            [
                "not-a-dict",
                42,
                {"corrected_text": "missing original"},
                {"original_fragment": " ", "corrected_text": "blank"},
                None,
            ]
        )
        assert parsed_corrections == []
