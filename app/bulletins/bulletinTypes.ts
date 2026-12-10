export type SubjectLanguage = 'fr' | 'ar';
export type BulletinMode = 'classic' | 'franco_arabic';
export type BulletinOrientation = 'landscape' | 'portrait';

export interface BulletinNoteItem {
  name: string;
  language: SubjectLanguage;
  noteClasse: number | null;
  noteCompo: number | null;
  moyenneMatiere: number | null;
  coeff: number;
  points: number;
  isExempt: boolean;
}

export interface BulletinStudentData {
  id: string | number;
  first_name: string;
  last_name: string;
  matricule?: string;
  notes: BulletinNoteItem[];
  notesFr: BulletinNoteItem[];
  notesAr: BulletinNoteItem[];
  moyenne: number;
  totalPoints: number;
  totalCoeffs: number;
  rang: number;
  isExAequo: boolean;
  moyenneFr: number;
  totalPointsFr: number;
  totalCoeffsFr: number;
  rangFr: number;
  isExAequoFr: boolean;
  moyenneAr: number;
  totalPointsAr: number;
  totalCoeffsAr: number;
  rangAr: number;
  isExAequoAr: boolean;
}

export interface SectionClassStats {
  avg: number;
  highest: number;
  lowest: number;
}

export interface ClassBulletinStats {
  global: SectionClassStats;
  fr: SectionClassStats;
  ar: SectionClassStats;
}

export const ARABIC_FONT_STACK =
  '"Cairo", "Noto Naskh Arabic", "Tahoma", "Segoe UI", "Arial", sans-serif';
export const LATIN_FONT_STACK =
  '"Inter", "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif';

export function formatScoreFR(value: number | null | undefined): string {
  if (value === null || value === undefined || isNaN(value)) return '—';
  return value.toFixed(2).replace('.', ',');
}

export function formatRankFr(rank: number, isExAequo?: boolean): string {
  const base = rank === 1 ? '1er(e)' : `${rank}ème`;
  return isExAequo ? `${base} ex` : base;
}

export function formatRankAr(rank: number, isExAequo?: boolean): string {
  return isExAequo ? `${rank} مكرر` : `${rank}`;
}

export function getStudentCode(student: { id: string | number; matricule?: string }): string {
  if (student.matricule && String(student.matricule).trim()) {
    return String(student.matricule).trim().toUpperCase();
  }
  const rawId = String(student.id || '').trim();
  if (/^\d+$/.test(rawId)) {
    return `EL${rawId.padStart(3, '0')}`;
  }
  return `EL${rawId.slice(0, 4).toUpperCase()}`;
}

export function getShortAppreciation(
  note: number | null,
  baseScale: number,
  isExempt?: boolean
): string {
  if (isExempt || note === null) return 'Dispensé';
  const ratio = note / baseScale;
  if (ratio >= 0.8) return 'TBien';
  if (ratio >= 0.7) return 'Bien';
  if (ratio >= 0.6) return 'ABien';
  if (ratio >= 0.5) return 'Passable';
  if (ratio >= 0.35) return 'Insuffisant';
  return 'Faible';
}

export function getArabicMention(m: number, baseScale: number): string {
  const ratio = m / baseScale;
  if (ratio >= 0.8) return 'ممتاز';
  if (ratio >= 0.7) return 'جيد جداً';
  if (ratio >= 0.6) return 'جيد';
  if (ratio >= 0.5) return 'مقبول';
  return 'ناقص';
}

export function getArabicAppreciation(
  note: number | null,
  baseScale: number,
  isExempt?: boolean
): string {
  if (isExempt || note === null) return 'معفى (مبرر)';
  const ratio = note / baseScale;
  if (ratio >= 0.9) return 'عمل ممتاز';
  if (ratio >= 0.8) return 'جيد جداً';
  if (ratio >= 0.7) return 'جيد';
  if (ratio >= 0.6) return 'مستحسن';
  if (ratio >= 0.5) return 'مقبول';
  if (ratio >= 0.4) return 'ناقص';
  return 'ضعيف';
}

export function translatePeriodToArabic(period: string): string {
  const normalized = period.trim().toLowerCase();
  const map: Record<string, string> = {
    '1er trimestre': 'الفصل الأول',
    '2e trimestre': 'الفصل الثاني',
    '3e trimestre': 'الفصل الثالث',
    'examen final': 'الامتحان النهائي',
    'composition du mois de janvier': 'اختبار شهر يناير',
    'composition du mois de février': 'اختبار شهر فبراير',
    'composition du mois de mars': 'اختبار شهر مارس',
    "composition du mois d'avril": 'اختبار شهر أبريل',
    'composition du mois de mai': 'اختبار شهر مايو',
    'composition du mois de juin': 'اختبار شهر يونيو',
    'composition du mois de juillet': 'اختبار شهر يوليو',
    "composition du mois d'août": 'اختبار شهر أغسطس',
    'composition du mois de septembre': 'اختبار شهر سبتمبر',
    "composition du mois d'octobre": 'اختبار شهر أكتوبر',
    'composition du mois de novembre': 'اختبار شهر نوفمبر',
    'composition du mois de décembre': 'اختبار شهر ديسمبر',
  };
  return map[normalized] || period;
}
