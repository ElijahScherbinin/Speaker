import { type CorrectionCategory } from '../model/CorrectionCategory';
import { type TutorLevel } from '../model/TutorLevel';

export interface CorrectionDto {
  original_fragment: string;
  corrected_text: string;
  explanation_text: string;
  correction_category: CorrectionCategory;
}

export interface CorrectionReportDto {
  corrections: CorrectionDto[];
}

export interface CorrectionAnalysisRequestDto {
  user_text: string;
  tutor_level: TutorLevel;
  correction_category_hint?: CorrectionCategory;
}
