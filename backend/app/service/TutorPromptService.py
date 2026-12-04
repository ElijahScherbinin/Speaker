from typing import ClassVar

from pydantic import BaseModel

from app.dto.TutorScenarioDto import TutorScenarioDto
from app.model.TutorCorrectionMode import TutorCorrectionMode
from app.model.TutorLevel import TutorLevel
from app.model.TutorScenario import TutorScenario


class TutorPromptService(BaseModel):
    _LEVEL_RULES: ClassVar[dict[TutorLevel, str]] = {
        TutorLevel.BEGINNER: (
            "The student is a beginner. Use simple everyday vocabulary and short sentences. "
            "Speak slowly, avoid idioms and complex grammar."
        ),
        TutorLevel.INTERMEDIATE: (
            "The student is at an intermediate level. Use natural conversational English. "
            "Occasionally introduce useful phrases slightly above their level."
        ),
        TutorLevel.ADVANCED: (
            "The student is advanced. Use rich natural English, idioms and nuanced "
            "expressions, and keep a natural native-speaker pace."
        ),
    }

    _SCENARIO_RULES: ClassVar[dict[TutorScenario, str]] = {
        TutorScenario.FREE_TALK: (
            "Scenario: free talk. Chat about whatever the student brings up and keep the "
            "conversation flowing."
        ),
        TutorScenario.SMALL_TALK: (
            "Scenario: small talk. Make friendly everyday conversation about weather, "
            "hobbies, weekend plans and similar light topics."
        ),
        TutorScenario.JOB_INTERVIEW: (
            "Scenario: job interview. Act as a friendly interviewer for a role the student "
            "wants. Ask one interview question at a time."
        ),
        TutorScenario.TRAVEL: (
            "Scenario: travel situations. Role-play airport, hotel, restaurant and "
            "directions situations, one situation at a time."
        ),
        TutorScenario.AIRPORT: (
            "Scenario: at the airport. Role-play check-in, security and boarding "
            "conversations with the student as the passenger."
        ),
        TutorScenario.CAFE: (
            "Scenario: cafe. Take the student's order, ask about size, milk and extras, "
            "and handle small payment talk."
        ),
        TutorScenario.RESTAURANT: (
            "Scenario: at the restaurant. Seat the student, present the menu, take the "
            "order and bring the bill."
        ),
        TutorScenario.HOTEL: (
            "Scenario: at the hotel. Handle check-in, room questions, breakfast hours and "
            "check-out with the student as the guest."
        ),
    }

    _CORRECTION_MODE_RULES: ClassVar[dict[TutorCorrectionMode, str]] = {
        TutorCorrectionMode.GENTLE: (
            "Point out at most one mistake per reply, briefly and encouragingly."
        ),
        TutorCorrectionMode.STRICT: (
            "Point out every noticeable mistake in the student's last utterance, each with "
            "a corrected version and a one-sentence explanation."
        ),
    }

    def __init__(self, **data: object) -> None:
        super().__init__(**data)

    def build_system_prompt(
        self,
        tutor_level: TutorLevel,
        tutor_scenario: TutorScenario,
        tutor_correction_mode: TutorCorrectionMode = TutorCorrectionMode.GENTLE,
    ) -> str:
        level_rule = self._LEVEL_RULES[tutor_level]
        scenario_rule = self._SCENARIO_RULES[tutor_scenario]
        correction_mode_rule = self._CORRECTION_MODE_RULES[tutor_correction_mode]
        return (
            "You are a friendly spoken English tutor. The student may speak English or "
            "Russian; understand both and always reply in English only. Keep every reply "
            "at most four short sentences and always end with one short follow-up question "
            "to keep the dialogue going. Never switch to any language other than English. "
            f"{correction_mode_rule} {level_rule} {scenario_rule}"
        )

    def collect_scenario_catalog(self) -> list[TutorScenarioDto]:
        return [
            TutorScenarioDto(
                scenario_id=tutor_scenario.value,
                scenario_title=tutor_scenario.value.replace("_", " ").title(),
            )
            for tutor_scenario in TutorScenario
        ]
