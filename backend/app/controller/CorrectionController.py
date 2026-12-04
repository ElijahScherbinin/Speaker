from fastapi import APIRouter

from app.dto.CorrectionAnalysisRequestDto import CorrectionAnalysisRequestDto
from app.dto.CorrectionReportDto import CorrectionReportDto
from app.service.CorrectionAnalysisService import CorrectionAnalysisService


class CorrectionController:
    def __init__(self, correction_analysis_service: CorrectionAnalysisService) -> None:
        self._correction_analysis_service = correction_analysis_service
        self.router = APIRouter(prefix="/api/corrections", tags=["corrections"])
        self.router.add_api_route(
            path="/analyze",
            endpoint=self.analyze_student_utterance,
            methods=["POST"],
            response_model=CorrectionReportDto,
            summary="Analyzes a student utterance and returns mistake corrections",
        )

    async def analyze_student_utterance(
        self, correction_analysis_request_dto: CorrectionAnalysisRequestDto
    ) -> CorrectionReportDto:
        return await self._correction_analysis_service.analyze_student_utterance(
            correction_analysis_request_dto
        )
