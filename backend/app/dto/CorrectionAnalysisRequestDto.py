from pydantic import BaseModel

from app.model.CorrectionCategory import CorrectionCategory
from app.model.TutorLevel import TutorLevel


class CorrectionAnalysisRequestDto(BaseModel):
    user_text: str
    tutor_level: TutorLevel
    correction_category_hint: CorrectionCategory | None = None
