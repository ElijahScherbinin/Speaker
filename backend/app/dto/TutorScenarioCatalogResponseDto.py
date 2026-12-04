from pydantic import BaseModel

from app.dto.TutorScenarioDto import TutorScenarioDto


class TutorScenarioCatalogResponseDto(BaseModel):
    tutor_scenarios: list[TutorScenarioDto]
