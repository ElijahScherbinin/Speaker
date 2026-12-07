import { TutorCorrectionMode } from '../model/TutorCorrectionMode';
import { TutorLevel } from '../model/TutorLevel';
import { TutorScenario } from '../model/TutorScenario';

export class UiPreferencesMapper {
  parseTutorLevel(storedTutorLevel: string | null): TutorLevel | null {
    return this.parseEnumValue(Object.values(TutorLevel), storedTutorLevel);
  }

  parseTutorScenario(storedTutorScenario: string | null): TutorScenario | null {
    return this.parseEnumValue(Object.values(TutorScenario), storedTutorScenario);
  }

  parseTutorCorrectionMode(storedTutorCorrectionMode: string | null): TutorCorrectionMode | null {
    return this.parseEnumValue(Object.values(TutorCorrectionMode), storedTutorCorrectionMode);
  }

  parseIsMuted(storedIsMuted: string | null): boolean | null {
    if (storedIsMuted !== 'true' && storedIsMuted !== 'false') {
      return null;
    }
    return storedIsMuted === 'true';
  }

  serializeIsMuted(isMuted: boolean): string {
    return isMuted ? 'true' : 'false';
  }

  private parseEnumValue<T extends string>(
    allowedEnumValues: readonly T[],
    storedValue: string | null,
  ): T | null {
    if (storedValue === null || !allowedEnumValues.includes(storedValue as T)) {
      return null;
    }
    return storedValue as T;
  }
}
