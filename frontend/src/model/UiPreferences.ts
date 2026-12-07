import { type TutorCorrectionMode } from './TutorCorrectionMode';
import { type TutorLevel } from './TutorLevel';
import { type TutorScenario } from './TutorScenario';

export interface UiPreferences {
  tutorLevel: TutorLevel | null;
  tutorScenario: TutorScenario | null;
  tutorCorrectionMode: TutorCorrectionMode | null;
  isMuted: boolean | null;
}
