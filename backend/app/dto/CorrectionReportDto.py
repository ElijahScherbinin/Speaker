from pydantic import BaseModel

from app.dto.CorrectionDto import CorrectionDto


class CorrectionReportDto(BaseModel):
    corrections: list[CorrectionDto]
