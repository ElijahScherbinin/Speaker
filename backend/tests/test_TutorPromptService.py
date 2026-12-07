import pytest

from app.dto.TutorScenarioCatalogResponseDto import TutorScenarioCatalogResponseDto
from app.model.TutorCorrectionMode import TutorCorrectionMode
from app.model.TutorLevel import TutorLevel
from app.model.TutorScenario import TutorScenario
from app.service.TutorPromptService import TutorPromptService

EXPECTED_SCENARIO_COUNT: int = 3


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

    def test_pre_beginner_level_rule_mentions_simplest_vocabulary(
        self, tutor_prompt_service: TutorPromptService
    ) -> None:
        system_prompt = tutor_prompt_service.build_system_prompt(
            TutorLevel.PRE_BEGINNER, TutorScenario.FREE_TALK
        )
        assert "pre-beginner" in system_prompt
        assert "simplest everyday vocabulary" in system_prompt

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

    def test_scenario_rule_is_included_for_every_scenario(
        self, tutor_prompt_service: TutorPromptService
    ) -> None:
        for tutor_scenario in TutorScenario:
            system_prompt = tutor_prompt_service.build_system_prompt(
                TutorLevel.BEGINNER, tutor_scenario
            )
            assert tutor_scenario.value.replace("_", " ") in system_prompt

    def test_followup_question_instruction_is_included(
        self, tutor_prompt_service: TutorPromptService
    ) -> None:
        system_prompt = tutor_prompt_service.build_system_prompt(
            TutorLevel.BEGINNER, TutorScenario.SMALL_TALK
        )
        assert "follow-up question" in system_prompt

    def test_gentle_mode_limits_correction_to_one_mistake(
        self, tutor_prompt_service: TutorPromptService
    ) -> None:
        system_prompt = tutor_prompt_service.build_system_prompt(
            TutorLevel.BEGINNER,
            TutorScenario.FREE_TALK,
            TutorCorrectionMode.GENTLE,
        )
        assert "at most one mistake" in system_prompt

    def test_strict_mode_demands_every_mistake(
        self, tutor_prompt_service: TutorPromptService
    ) -> None:
        system_prompt = tutor_prompt_service.build_system_prompt(
            TutorLevel.BEGINNER,
            TutorScenario.FREE_TALK,
            TutorCorrectionMode.STRICT,
        )
        assert "every noticeable mistake" in system_prompt

    def test_correction_mode_defaults_to_gentle(
        self, tutor_prompt_service: TutorPromptService
    ) -> None:
        default_mode_prompt = tutor_prompt_service.build_system_prompt(
            TutorLevel.BEGINNER, TutorScenario.FREE_TALK
        )
        explicit_gentle_prompt = tutor_prompt_service.build_system_prompt(
            TutorLevel.BEGINNER, TutorScenario.FREE_TALK, TutorCorrectionMode.GENTLE
        )
        assert default_mode_prompt == explicit_gentle_prompt


class TestTutorPromptServiceCollectScenarioCatalog:
    @pytest.fixture()
    def tutor_prompt_service(self) -> TutorPromptService:
        return TutorPromptService()

    def test_catalog_contains_all_scenarios_with_titles(
        self, tutor_prompt_service: TutorPromptService
    ) -> None:
        catalog_response_dto = TutorScenarioCatalogResponseDto(
            tutor_scenarios=tutor_prompt_service.collect_scenario_catalog()
        )
        scenario_ids = [
            tutor_scenario_dto.scenario_id
            for tutor_scenario_dto in catalog_response_dto.tutor_scenarios
        ]
        assert len(scenario_ids) == EXPECTED_SCENARIO_COUNT
        assert scenario_ids == [tutor_scenario.value for tutor_scenario in TutorScenario]
        assert "Free Talk" in [
            tutor_scenario_dto.scenario_title
            for tutor_scenario_dto in catalog_response_dto.tutor_scenarios
        ]
