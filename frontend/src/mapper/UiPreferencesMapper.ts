import { type UiPreferences } from '../model/UiPreferences';
import { TutorCorrectionMode } from '../model/TutorCorrectionMode';
import { TutorLevel } from '../model/TutorLevel';
import { TutorScenario } from '../model/TutorScenario';

export class UiPreferencesMapper {
  toStoredDto(uiPreferences: UiPreferences): string {
    const storedPreferencesDto: Record<string, string> = {};
    if (uiPreferences.tutorLevel !== null) {
      storedPreferencesDto.tutor_level = uiPreferences.tutorLevel;
    }
    if (uiPreferences.tutorScenario !== null) {
      storedPreferencesDto.tutor_scenario = uiPreferences.tutorScenario;
    }
    if (uiPreferences.tutorCorrectionMode !== null) {
      storedPreferencesDto.tutor_correction_mode = uiPreferences.tutorCorrectionMode;
    }
    if (uiPreferences.isMuted !== null) {
      storedPreferencesDto.is_muted = String(uiPreferences.isMuted);
    }
    return Object.entries(storedPreferencesDto)
      .map(([storedKey, storedValue]) => `${storedKey}=${storedValue}`)
      .join(';');
  }

  toDomain(storedPreferences: string): UiPreferences {
    const storedEntries = new Map<string, string>();
    for (const storedPair of storedPreferences.split(';')) {
      const separatorIndex = storedPair.indexOf('=');
      if (separatorIndex < 0) {
        continue;
      }
      storedEntries.set(storedPair.slice(0, separatorIndex), storedPair.slice(separatorIndex + 1));
    }
    return {
      tutorLevel: this.parseEnumValue(Object.values(TutorLevel), storedEntries.get('tutor_level')),
      tutorScenario: this.parseEnumValue(
        Object.values(TutorScenario),
        storedEntries.get('tutor_scenario'),
      ),
      tutorCorrectionMode: this.parseEnumValue(
        Object.values(TutorCorrectionMode),
        storedEntries.get('tutor_correction_mode'),
      ),
      isMuted: this.parseBooleanValue(storedEntries.get('is_muted')),
    };
  }

  private parseEnumValue<T extends string>(
    allowedEnumValues: readonly T[],
    storedValue: string | undefined,
  ): T | null {
    if (storedValue === undefined || !allowedEnumValues.includes(storedValue as T)) {
      return null;
    }
    return storedValue as T;
  }

  private parseBooleanValue(storedValue: string | undefined): boolean | null {
    if (storedValue !== 'true' && storedValue !== 'false') {
      return null;
    }
    return storedValue === 'true';
  }
}
