from typing import ClassVar

from app.model.TutorLevel import TutorLevel
from app.model.TutorScenario import TutorScenario


class TutorPromptService:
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
        TutorScenario.JOB_INTERVIEW: (
            "Scenario: job interview. Act as a friendly interviewer for a role the student "
            "wants. Ask one interview question at a time."
        ),
        TutorScenario.TRAVEL: (
            "Scenario: travel situations. Role-play airport, hotel, restaurant and "
            "directions situations, one situation at a time."
        ),
    }

    def build_system_prompt(self, tutor_level: TutorLevel, tutor_scenario: TutorScenario) -> str:
        level_rule = self._LEVEL_RULES[tutor_level]
        scenario_rule = self._SCENARIO_RULES[tutor_scenario]
        return (
            "You are a friendly spoken English tutor. The student may speak English or "
            "Russian; understand both and always reply in English only. Keep every reply "
            "at most four short sentences and always end with one short follow-up question "
            "to keep the dialogue going. Never switch to any language other than English. "
            f"{level_rule} {scenario_rule}"
        )
