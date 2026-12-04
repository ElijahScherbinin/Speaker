import { type CorrectionDto, type CorrectionReportDto } from '../dto/CorrectionDtos';
import { CorrectionCategory } from '../model/CorrectionCategory';
import { type Correction } from '../model/Correction';

export class CorrectionMapper {
  toDomainList(correctionDtos: readonly CorrectionDto[]): Correction[] {
    return correctionDtos
      .map((correctionDto) => this.toDomain(correctionDto))
      .filter((correction): correction is Correction => correction !== null);
  }

  private toDomain(correctionDto: CorrectionDto): Correction | null {
    if (
      typeof correctionDto.original_fragment !== 'string' ||
      typeof correctionDto.corrected_text !== 'string' ||
      typeof correctionDto.explanation_text !== 'string'
    ) {
      return null;
    }
    return {
      originalFragment: correctionDto.original_fragment,
      correctedText: correctionDto.corrected_text,
      explanationText: correctionDto.explanation_text,
      correctionCategory: this.parseCorrectionCategory(correctionDto.correction_category),
    };
  }

  private parseCorrectionCategory(correctionCategory: CorrectionCategory): CorrectionCategory {
    return Object.values(CorrectionCategory).includes(correctionCategory)
      ? correctionCategory
      : CorrectionCategory.GRAMMAR;
  }
}

export function toCorrectionReportDto(corrections: readonly Correction[]): CorrectionReportDto {
  return { corrections: corrections.map((correction) => toCorrectionDto(correction)) };
}

export function toCorrectionDto(correction: Correction): CorrectionDto {
  return {
    original_fragment: correction.originalFragment,
    corrected_text: correction.correctedText,
    explanation_text: correction.explanationText,
    correction_category: correction.correctionCategory,
  };
}
