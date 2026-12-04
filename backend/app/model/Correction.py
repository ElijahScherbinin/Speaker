from app.model.CorrectionCategory import CorrectionCategory


class Correction:
    def __init__(
        self,
        original_fragment: str,
        corrected_text: str,
        explanation_text: str,
        correction_category: CorrectionCategory,
    ) -> None:
        self._original_fragment = original_fragment
        self._corrected_text = corrected_text
        self._explanation_text = explanation_text
        self._correction_category = correction_category

    @property
    def original_fragment(self) -> str:
        return self._original_fragment

    @property
    def corrected_text(self) -> str:
        return self._corrected_text

    @property
    def explanation_text(self) -> str:
        return self._explanation_text

    @property
    def correction_category(self) -> CorrectionCategory:
        return self._correction_category
