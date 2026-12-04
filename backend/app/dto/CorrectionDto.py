from pydantic import BaseModel

from app.model.CorrectionCategory import CorrectionCategory


class CorrectionDto(BaseModel):
    original_fragment: str
    corrected_text: str
    explanation_text: str
    correction_category: CorrectionCategory
