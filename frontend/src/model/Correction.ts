import { CorrectionCategory } from './CorrectionCategory';

export interface Correction {
  originalFragment: string;
  correctedText: string;
  explanationText: string;
  correctionCategory: CorrectionCategory;
}
