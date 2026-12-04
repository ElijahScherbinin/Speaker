import pytest

from app.model.TutorLevel import TutorLevel
from app.model.TutorScenario import TutorScenario
from app.service.TutorPromptService import TutorPromptService


class TestTutorPromptServiceBuildSystemPrompt:
    @pytest.fixture()
    def tutor_prompt_service(self) -> TutorPromptService:
        return TutorPromptService()

    def test_returns_english_only_instruction_for_every_level(
        self, tutor_prompt_service: TutorPromptService
    ) -> None:
        for tutor_level in TutorLevel:
            system_prompt = tutor_prompt_service.build_system_prompt(
                tutor_level, TutorScenario.FREE_TALK
            )
            assert "English only" in system_prompt

    def test_beginner_level_rule_mentions_simple_vocabulary(
        self, tutor_prompt_service: TutorPromptService
    ) -> None:
        system_prompt = tutor_prompt_service.build_system_prompt(
            TutorLevel.BEGINNER, TutorScenario.FREE_TALK
        )
        assert "beginner" in system_prompt
        assert "simple everyday vocabulary" in system_prompt

    def test_advanced_level_rule_mentions_idioms(
        self, tutor_prompt_service: TutorPromptService
    ) -> None:
        system_prompt = tutor_prompt_service.build_system_prompt(
            TutorLevel.ADVANCED, TutorScenario.FREE_TALK
        )
        assert "idioms" in system_prompt

    def test_scenario_rule_is_included(self, tutor_prompt_service: TutorPromptService) -> None:
        system_prompt = tutor_prompt_service.build_system_prompt(
            TutorLevel.BEGINNER, TutorScenario.JOB_INTERVIEW
        )
        assert "job interview" in system_prompt

    def test_followup_question_instruction_is_included(
        self, tutor_prompt_service: TutorPromptService
    ) -> None:
        system_prompt = tutor_prompt_service.build_system_prompt(
            TutorLevel.BEGINNER, TutorScenario.TRAVEL
        )
        assert "follow-up question" in system_prompt
