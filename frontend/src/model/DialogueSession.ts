import { type Correction } from './Correction';
import { type Message } from './Message';
import { TutorLevel } from './TutorLevel';
import { TutorScenario } from './TutorScenario';

export interface DialogueSession {
  sessionId: string;
  startedAtIso: string;
  tutorLevel: TutorLevel;
  tutorScenario: TutorScenario;
  messages: Message[];
  corrections: Correction[];
}
