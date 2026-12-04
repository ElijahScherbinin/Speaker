from fastapi import APIRouter

from app.dto.TutorScenarioCatalogResponseDto import TutorScenarioCatalogResponseDto
from app.service.TutorPromptService import TutorPromptService


class TutorScenarioController:
    def __init__(self, tutor_prompt_service: TutorPromptService) -> None:
        self._tutor_prompt_service = tutor_prompt_service
        self.router = APIRouter(prefix="/api/tutor", tags=["tutor"])
        self.router.add_api_route(
            path="/scenarios",
            endpoint=self.read_scenario_catalog,
            methods=["GET"],
            response_model=TutorScenarioCatalogResponseDto,
            summary="Returns the tutor scenario catalog",
        )

    async def read_scenario_catalog(self) -> TutorScenarioCatalogResponseDto:
        return TutorScenarioCatalogResponseDto(
            tutor_scenarios=self._tutor_prompt_service.collect_scenario_catalog()
        )
