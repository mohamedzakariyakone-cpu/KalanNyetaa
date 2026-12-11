export const EVALUATION_PERIODS = [
  '1er Trimestre',
  '2e Trimestre',
  '3e Trimestre',
  'Examen Final',
  'composition du mois de janvier',
  'composition du mois de février',
  'composition du mois de mars',
  "composition du mois d'avril",
  'composition du mois de mai',
  'composition du mois de juin',
  'composition du mois de juillet',
  "composition du mois d'août",
  'composition du mois de septembre',
  "composition du mois d'octobre",
  'composition du mois de novembre',
  'composition du mois de décembre',
] as const;

export function isSecondCycleClass(className?: string | null): boolean {
  if (!className) return false;
  const name = className.toLowerCase();
  return (
    name.includes('7') ||
    name.includes('8') ||
    name.includes('9') ||
    name.includes('10') ||
    name.includes('11') ||
    name.includes('12')
  );
}

export function getBaseScaleForClass(className?: string | null): 10 | 20 {
  return isSecondCycleClass(className) ? 20 : 10;
}

export function getPassingThresholdForClass(className?: string | null): 5 | 10 {
  return isSecondCycleClass(className) ? 10 : 5;
}

/**
 * Une matière est dispensée/exemptée lorsqu'une ligne existe avec
 * grade_value === null ET compo_value === null (ou valeur héritée -1).
 */
export function isGradeRecordExempt(gradeRecord: any): boolean {
  if (!gradeRecord) return false;
  const gVal = gradeRecord.grade_value;
  const cVal = gradeRecord.compo_value;
  if (Number(gVal) === -1 || Number(cVal) === -1) return true;
  return (gVal === null || gVal === undefined) && (cVal === null || cVal === undefined);
}

/**
 * Calcule la moyenne normalisée (sur /10 ou /20) et les points pondérés d'une matière,
 * en respectant strictement la formule malienne 1er cycle / 2nd cycle.
 */
export function computeSubjectGrade(
  gradeRecord: any,
  coeffRaw: number,
  isSecondCycle: boolean
): {
  isExempt: boolean;
  noteClasse: number | null;
  noteCompo: number | null;
  moyenneMatiere: number | null;
  points: number;
  coeff: number;
} {
  const coeff = Number(coeffRaw) > 0 ? Number(coeffRaw) : 1;

  if (isGradeRecordExempt(gradeRecord)) {
    return {
      isExempt: true,
      noteClasse: null,
      noteCompo: null,
      moyenneMatiere: null,
      points: 0,
      coeff,
    };
  }

  const noteClasse =
    gradeRecord && gradeRecord.grade_value !== null && gradeRecord.grade_value !== undefined
      ? parseFloat(gradeRecord.grade_value) || 0
      : 0;
  const noteCompo =
    gradeRecord && gradeRecord.compo_value !== null && gradeRecord.compo_value !== undefined
      ? parseFloat(gradeRecord.compo_value) || 0
      : 0;

  const normClasse = noteClasse / coeff;
  const normCompo = noteCompo / coeff;

  const moyenneMatiere = isSecondCycle
    ? (normClasse + normCompo * 2) / 3
    : normCompo;

  const points = moyenneMatiere * coeff;

  return {
    isExempt: false,
    noteClasse,
    noteCompo,
    moyenneMatiere: parseFloat(moyenneMatiere.toFixed(2)),
    points,
    coeff,
  };
}
