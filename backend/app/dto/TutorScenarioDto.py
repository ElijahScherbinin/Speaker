from pydantic import BaseModel


class TutorScenarioDto(BaseModel):
    scenario_id: str
    scenario_title: str
