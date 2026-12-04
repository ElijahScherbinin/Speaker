import { DialogueRole } from './DialogueRole';

export interface Message {
  role: DialogueRole;
  text: string;
}
