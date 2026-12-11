'use client';

import { Fragment, useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '@/utils/supabase';
import { offlineFetch, offlineWrite, fetchAllRows } from '@/utils/offlineApi';
import { useCacheRefresh } from '@/hooks/useCacheRefresh';
import { useYear } from '@/context/YearContext';
import {
  Settings, PenTool, BarChart3, FileText, Plus, Trash2,
  Download, Trophy, Search, ChevronLeft, ChevronRight,
  Filter, ArrowRight, Maximize2, Minimize2,
  ArrowUp, ArrowDown, ArrowUpDown, Edit3, Check, X, Loader2,
  Languages, Columns2, Calculator, Database,
  Upload, Printer, RectangleVertical, Building2, Save
} from 'lucide-react';
import ClassicBulletinPdf from './ClassicBulletinPdf';
import FrancoArabicBulletinPdf, {
  SubjectLanguage,
  BulletinNoteItem,
  BulletinStudentData,
  BulletinOrientation,
  ClassBulletinStats,
  getArabicMention,
  formatRankFr,
} from './FrancoArabicBulletinPdf';
import type { BulletinMode } from './bulletinTypes';

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const ARABIC_KEYWORD_REGEX =
  /\b(arabe|coran|qur'?an|fiqh|fikh|hadith|hadis|tawhid|taouhid|tajwid|tajweed|sira|sirah|nahw|sarf|incha|qiraa|tarbiya|islami|islamique|récitation coranique|recitation coranique|éducation islamique|education islamique|lecture arabe|grammaire arabe|conjugaison arabe|orthographe arabe|rédaction arabe|redaction arabe)\b/i;

function detectSubjectLanguage(subjectName: string): SubjectLanguage {
  if (!subjectName) return 'fr';
  if (ARABIC_CHAR_REGEX.test(subjectName) || ARABIC_KEYWORD_REGEX.test(subjectName)) {
    return 'ar';
  }
  return 'fr';
}

function isMissingColumnError(error: any, columnName: string): boolean {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || error.details || error.hint || '').toLowerCase();
  return code === '42703' || code === 'PGRST204' || msg.includes(columnName.toLowerCase());
}

export default function EngineScolaire() {
  const { selectedYearId, isReadOnly, isLoading: yearLoading, selectedYear } = useYear();

  const [tab, setTab] = useState<'saisie' | 'resultats' | 'config'>('saisie');
  const [loading, setLoading] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [classes, setClasses] = useState<any[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [period, setPeriod] = useState('1er Trimestre');
  const [year, setYear] = useState(selectedYear?.label || '2025-2026');
  const [subjects, setSubjects] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [rawGrades, setRawGrades] = useState<any[]>([]);
  const [searchSaisie, setSearchSaisie] = useState('');
  const [searchBulletins, setSearchBulletins] = useState('');
  const [newSubName, setNewSubName] = useState('');
  const [newSubCoeff, setNewSubCoeff] = useState('1');
  const [newSubLang, setNewSubLang] = useState<SubjectLanguage>('fr');
  const [currentStudentIndex, setCurrentStudentIndex] = useState(0);
  const [savedGrades, setSavedGrades] = useState<Set<string>>(new Set());
  const [deletedGrades, setDeletedGrades] = useState<Set<string>>(new Set());
  const [gradesRevision, setGradesRevision] = useState(0);
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');
  const [sectionFilter, setSectionFilter] = useState<'all' | SubjectLanguage>('all');
  const [isExpanded, setIsExpanded] = useState(false);
  const inputRefs = useRef<{ [key: string]: HTMLInputElement | null }>({});
  const loadRequestIdRef = useRef(0);
  const [school, setSchool] = useState<any>(null);
  const [loadingSchool, setLoadingSchool] = useState(true);
  const [schoolLogo, setSchoolLogo] = useState<string | null>(null);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [logoFeedback, setLogoFeedback] = useState<string | null>(null);
  const logoFileInputRef = useRef<HTMLInputElement | null>(null);

  // Modale discrète pour personnaliser les informations de l'école sur les bulletins
  const [showSchoolModal, setShowSchoolModal] = useState(false);
  const [savingSchoolInfo, setSavingSchoolInfo] = useState(false);
  const [schoolForm, setSchoolForm] = useState({
    name: '',
    academie: '',
    rive: '',
    cap: '',
    address: '',
    city: '',
    phone: '',
  });

  // Options Mode Bulletin : Classique (défaut) vs Franco-Arabe (Paysage ou Portrait)
  const [bulletinMode, setBulletinMode] = useState<BulletinMode>('classic');
  const [francoArabicCombined, setFrancoArabicCombined] = useState<boolean>(false);
  const [francoArabicOrientation, setFrancoArabicOrientation] = useState<BulletinOrientation>('landscape');
  const [dbMissingLanguageCol, setDbMissingLanguageCol] = useState<boolean>(false);

  // États pour le réordonnancement et la modification des matières
  const [isReorderMode, setIsReorderMode] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editSubName, setEditSubName] = useState('');
  const [editSubCoeff, setEditSubCoeff] = useState('1');
  const [editSubLang, setEditSubLang] = useState<SubjectLanguage>('fr');

  const isFrancoArabic = bulletinMode === 'franco_arabic';
  const isEffectiveLandscape = isFrancoArabic && francoArabicOrientation === 'landscape';
  const effectiveLogoSrc = schoolLogo || school?.logo_url || null;

  useEffect(() => {
    if (selectedYear?.label) {
      setYear(selectedYear.label);
    }
  }, [selectedYear?.label]);

  useCacheRefresh({
    cachePattern: /^(class_subjects:|student_grades:)/,
    onInvalidate: () => {
      if (selectedClassId) {
        loadClassData(true);
      }
    },
    debounceMs: 150,
    refreshOnFocus: true,
    refreshOnVisibilityChange: true,
    refreshIntervalMs: 120000,
  });

  const isSecondCycle = useMemo(() => {
    const currentClass = classes.find(c => c.id === selectedClassId);
    if (!currentClass) return false;
    const name = currentClass.name.toLowerCase();
    return name.includes('7') || name.includes('8') || name.includes('9') || name.includes('10') || name.includes('11') || name.includes('12');
  }, [selectedClassId, classes]);

  const baseScale = isSecondCycle ? 20 : 10;

  useEffect(() => {
    async function getClasses() {
      if (!selectedYearId) return;
      const { data, error } = await offlineFetch<any[]>(`bulletins_classes:${selectedYearId}`, async () => {
        return await supabase.from('classes').select('*').eq('academic_year_id', selectedYearId);
      });
      if (error) console.error('Erreur récupération classes hors ligne :', error);
      setClasses(data || []);
    }
    if (!yearLoading && selectedYearId) {
      getClasses();
    }
  }, [selectedYearId, yearLoading]);

  useEffect(() => {
    async function fetchSchool() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { data: profile } = await supabase
          .from('profiles')
          .select('school_id')
          .eq('id', user.id)
          .maybeSingle();

        if (profile?.school_id) {
          const { data, error } = await offlineFetch<any>(`bulletins_school:${profile.school_id}`, async () => {
            return await supabase
              .from('schools')
              .select('*')
              .eq('id', profile.school_id)
              .maybeSingle();
          });
          if (error) throw error;
          if (data) {
            let mergedSchool = { ...data };
            if (typeof window !== 'undefined') {
              try {
                const localInfo = JSON.parse(
                  localStorage.getItem(`bulletin_school_info:${data.id}`) ||
                  localStorage.getItem('bulletin_school_info:default') ||
                  'null'
                );
                if (localInfo && typeof localInfo === 'object') {
                  mergedSchool = {
                    ...mergedSchool,
                    name: localInfo.name ?? mergedSchool.name,
                    academie: localInfo.academie ?? mergedSchool.academie,
                    rive: localInfo.rive ?? mergedSchool.rive,
                    cap: localInfo.cap ?? mergedSchool.cap,
                    address: localInfo.address ?? mergedSchool.address,
                    city: localInfo.city ?? mergedSchool.city,
                    phone: localInfo.phone ?? mergedSchool.phone,
                  };
                }
              } catch { }
            }
            setSchool(mergedSchool);
            // Synchroniser le logo de l'école (BDD en priorité, sinon localStorage)
            if (typeof window !== 'undefined') {
              const localLogo =
                localStorage.getItem(`school_logo:${data.id}`) ||
                localStorage.getItem('school_logo:default');
              setSchoolLogo(data.logo_url || localLogo || null);
            } else if (data.logo_url) {
              setSchoolLogo(data.logo_url);
            }
            // Synchroniser les options Franco-Arabe depuis la BDD si présentes, sinon depuis localStorage
            const localKey = `bulletin_options:${data.id}`;
            let localPrefs: { mode?: BulletinMode; combined?: boolean; orientation?: BulletinOrientation } = {};
            if (typeof window !== 'undefined') {
              try {
                localPrefs = JSON.parse(localStorage.getItem(localKey) || '{}');
              } catch { }
            }
            if (data.bulletin_mode === 'classic' || data.bulletin_mode === 'franco_arabic') {
              setBulletinMode(data.bulletin_mode);
            } else if (localPrefs.mode === 'classic' || localPrefs.mode === 'franco_arabic') {
              setBulletinMode(localPrefs.mode);
            }
            if (typeof data.franco_arabic_combined === 'boolean') {
              setFrancoArabicCombined(data.franco_arabic_combined);
            } else if (typeof localPrefs.combined === 'boolean') {
              setFrancoArabicCombined(localPrefs.combined);
            }
            if (data.franco_arabic_orientation === 'landscape' || data.franco_arabic_orientation === 'portrait') {
              setFrancoArabicOrientation(data.franco_arabic_orientation);
            } else if (localPrefs.orientation === 'landscape' || localPrefs.orientation === 'portrait') {
              setFrancoArabicOrientation(localPrefs.orientation);
            }
          }
        }
      } catch (error) {
        console.error('Erreur récupération école:', error);
      } finally {
        setLoadingSchool(false);
      }
    }
    fetchSchool();
  }, []);

  // Chargement initial local avant même la réponse école (évite le clignotement)
  useEffect(() => {
    if (typeof window === 'undefined' || school?.id) return;
    try {
      const saved = JSON.parse(localStorage.getItem('bulletin_options:default') || '{}');
      if (saved.mode === 'classic' || saved.mode === 'franco_arabic') {
        setBulletinMode(saved.mode);
      }
      if (typeof saved.combined === 'boolean') {
        setFrancoArabicCombined(saved.combined);
      }
      if (saved.orientation === 'landscape' || saved.orientation === 'portrait') {
        setFrancoArabicOrientation(saved.orientation);
      }
      const savedLogo = localStorage.getItem('school_logo:default');
      if (savedLogo) {
        setSchoolLogo(savedLogo);
      }
    } catch { }
  }, [school?.id]);

  const persistBulletinOptions = async (
    mode: BulletinMode,
    combined: boolean,
    orientation: BulletinOrientation = francoArabicOrientation
  ) => {
    setBulletinMode(mode);
    setFrancoArabicCombined(combined);
    setFrancoArabicOrientation(orientation);
    if (mode === 'classic') {
      setSectionFilter('all');
      setSelectedSubjectFilter('all');
    }

    if (typeof window !== 'undefined') {
      const payload = JSON.stringify({ mode, combined, orientation });
      localStorage.setItem('bulletin_options:default', payload);
      if (school?.id) {
        localStorage.setItem(`bulletin_options:${school.id}`, payload);
      }
    }

    if (school?.id) {
      try {
        const { error } = await supabase
          .from('schools')
          .update({
            bulletin_mode: mode,
            franco_arabic_combined: combined,
            franco_arabic_orientation: orientation,
          })
          .eq('id', school.id);
        if (
          error &&
          !isMissingColumnError(error, 'bulletin_mode') &&
          !isMissingColumnError(error, 'franco_arabic_combined') &&
          !isMissingColumnError(error, 'franco_arabic_orientation')
        ) {
          console.error('Erreur sauvegarde options bulletin :', error);
        }
      } catch { }
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLogoFeedback('Veuillez sélectionner une image (PNG, JPG, WEBP ou SVG).');
      return;
    }

    setIsUploadingLogo(true);
    setLogoFeedback(null);

    try {
      // Conversion en PNG haute netteté (max 400x400) : zéro problème CORS en PDF et affichage instantané
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Lecture fichier impossible'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Image invalide'));
          img.onload = () => {
            const MAX_SIZE = 400;
            let w = img.naturalWidth || img.width || MAX_SIZE;
            let h = img.naturalHeight || img.height || MAX_SIZE;
            if (w > MAX_SIZE || h > MAX_SIZE) {
              const ratio = Math.min(MAX_SIZE / w, MAX_SIZE / h);
              w = Math.round(w * ratio);
              h = Math.round(h * ratio);
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(String(reader.result));
              return;
            }
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/png'));
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });

      setSchoolLogo(dataUrl);
      setSchool((prev: any) => (prev ? { ...prev, logo_url: dataUrl } : prev));

      if (typeof window !== 'undefined') {
        localStorage.setItem('school_logo:default', dataUrl);
        if (school?.id) {
          localStorage.setItem(`school_logo:${school.id}`, dataUrl);
        }
      }

      if (school?.id) {
        const { error } = await supabase
          .from('schools')
          .update({ logo_url: dataUrl })
          .eq('id', school.id);
        if (error) {
          console.error('Erreur sauvegarde logo école :', error);
          setLogoFeedback('Logo appliqué sur cet appareil (vérifiez la colonne logo_url dans Supabase).');
        } else {
          setLogoFeedback('Logo de l’école enregistré !');
        }
      } else {
        setLogoFeedback('Logo appliqué aux bulletins !');
      }
    } catch (err) {
      console.error('Erreur upload logo :', err);
      setLogoFeedback('Impossible de traiter cette image.');
    } finally {
      setIsUploadingLogo(false);
      if (logoFileInputRef.current) {
        logoFileInputRef.current.value = '';
      }
      setTimeout(() => setLogoFeedback(null), 3500);
    }
  };

  const handleRemoveLogo = async () => {
    setSchoolLogo(null);
    setSchool((prev: any) => (prev ? { ...prev, logo_url: null } : prev));

    if (typeof window !== 'undefined') {
      localStorage.removeItem('school_logo:default');
      if (school?.id) {
        localStorage.removeItem(`school_logo:${school.id}`);
      }
    }

    if (school?.id) {
      try {
        await supabase.from('schools').update({ logo_url: null }).eq('id', school.id);
      } catch { }
    }
    setLogoFeedback('Logo retiré.');
    setTimeout(() => setLogoFeedback(null), 2500);
  };

  const openSchoolModal = () => {
    setSchoolForm({
      name: school?.name || '',
      academie: school?.academie || '',
      rive: school?.rive || '',
      cap: school?.cap || '',
      address: school?.address || '',
      city: school?.city || '',
      phone: school?.phone || '',
    });
    setShowSchoolModal(true);
  };

  const handleSaveSchoolInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSchoolInfo) return;
    setSavingSchoolInfo(true);

    const cleaned = {
      name: schoolForm.name.trim(),
      academie: schoolForm.academie.trim(),
      rive: schoolForm.rive.trim(),
      cap: schoolForm.cap.trim(),
      address: schoolForm.address.trim(),
      city: schoolForm.city.trim(),
      phone: schoolForm.phone.trim(),
    };

    try {
      setSchool((prev: any) => ({ ...(prev || {}), ...cleaned }));

      if (typeof window !== 'undefined') {
        const serialized = JSON.stringify(cleaned);
        localStorage.setItem('bulletin_school_info:default', serialized);
        if (school?.id) {
          localStorage.setItem(`bulletin_school_info:${school.id}`, serialized);
        }
      }

      if (school?.id) {
        const { error } = await supabase
          .from('schools')
          .update(cleaned)
          .eq('id', school.id);

        if (error) {
          // Tentative de secours sur les colonnes de base si certaines colonnes optionnelles n'existent pas encore
          const { error: fallbackError } = await supabase
            .from('schools')
            .update({
              name: cleaned.name,
              address: cleaned.address,
              city: cleaned.city,
              phone: cleaned.phone,
            })
            .eq('id', school.id);
          if (fallbackError) {
            console.warn('Infos école enregistrées localement :', fallbackError.message);
          }
        }
      }

      setShowSchoolModal(false);
      setLogoFeedback('Informations de l’école mises à jour sur les bulletins !');
      setTimeout(() => setLogoFeedback(null), 3500);
    } finally {
      setSavingSchoolInfo(false);
    }
  };

  const getLocalLanguageMap = (classId: string, yearId: string): Record<string, SubjectLanguage> => {
    if (typeof window === 'undefined') return {};
    try {
      return JSON.parse(localStorage.getItem(`subject_language:${classId}:${yearId}`) || '{}');
    } catch {
      return {};
    }
  };

  const setLocalLanguageEntry = (classId: string, yearId: string, subjectId: string, lang: SubjectLanguage) => {
    if (typeof window === 'undefined') return;
    const key = `subject_language:${classId}:${yearId}`;
    const map = getLocalLanguageMap(classId, yearId);
    map[String(subjectId)] = lang;
    localStorage.setItem(key, JSON.stringify(map));
  };

  const enrichSubjectsWithLanguage = (subList: any[], classId: string, yearId: string) => {
    const localMap = getLocalLanguageMap(classId, yearId);
    let detectedDbColumn = false;

    const enriched = subList.map((sub) => {
      const hasDbValue = sub && (sub.language === 'fr' || sub.language === 'ar');
      if (hasDbValue) detectedDbColumn = true;
      const localOverride = localMap[String(sub.id)];
      const resolvedLang: SubjectLanguage = hasDbValue
        ? sub.language
        : localOverride === 'fr' || localOverride === 'ar'
          ? localOverride
          : detectSubjectLanguage(sub.subject_name);
      return {
        ...sub,
        language: resolvedLang,
      };
    });

    if (subList.length > 0) {
      setDbMissingLanguageCol(!detectedDbColumn);
    }

    return enriched;
  };

  useEffect(() => {
    if (selectedClassId) {
      loadClassData(false);
    } else {
      setSubjects([]);
      setStudents([]);
      setRawGrades([]);
    }
  }, [selectedClassId, period, year, selectedYearId]);

  const applySavedSubjectOrder = (subList: any[], classId: string, yearId: string) => {
    if (typeof window === 'undefined') return subList;
    const orderKey = `subject_order:${classId}:${yearId}`;
    const savedOrderRaw = localStorage.getItem(orderKey);
    if (!savedOrderRaw) return subList;
    try {
      const orderIds: string[] = JSON.parse(savedOrderRaw);
      return [...subList].sort((a, b) => {
        const idxA = orderIds.indexOf(String(a.id));
        const idxB = orderIds.indexOf(String(b.id));
        if (idxA === -1 && idxB === -1) return 0;
        if (idxA === -1) return 1;
        if (idxB === -1) return -1;
        return idxA - idxB;
      });
    } catch {
      return subList;
    }
  };

  async function loadClassData(silent = false) {
    if (!selectedYearId || !selectedClassId) return;

    const currentRequestId = ++loadRequestIdRef.current;

    if (!silent) {
      setLoading(true);
      setRawGrades([]);
      setSavedGrades(new Set());
    }

    try {
      const [subRes, stuRes, grdRes] = await Promise.all([
        offlineFetch<any[]>(`bulletins_subjects:${selectedClassId}:${selectedYearId}`, async () => {
          return await supabase
            .from('class_subjects')
            .select('*')
            .eq('class_id', selectedClassId)
            .eq('academic_year_id', selectedYearId);
        }),
        offlineFetch<any[]>(`bulletins_students:${selectedClassId}:${selectedYearId}`, async () => {
          return await supabase
            .from('students')
            .select('*')
            .eq('class_id', selectedClassId)
            .eq('academic_year_id', selectedYearId);
        }),
        offlineFetch<any[]>(`bulletins_grades:${selectedClassId}:${period}:${year}`, async () => {
          return await fetchAllRows((from, to) =>
            supabase
              .from('student_grades')
              .select('*')
              .eq('class_id', selectedClassId)
              .eq('period', period)
              .eq('academic_year', year)
              .range(from, to)
          );
        })
      ]);

      if (currentRequestId !== loadRequestIdRef.current) return;

      if (subRes.error) console.error('Erreur récupération matières hors ligne :', subRes.error);
      if (stuRes.error) console.error('Erreur récupération élèves hors ligne :', stuRes.error);
      if (grdRes.error) console.error('Erreur récupération notes hors ligne :', grdRes.error);

      const orderedSubjects = applySavedSubjectOrder(subRes.data || [], selectedClassId, String(selectedYearId));
      const enrichedSubjects = enrichSubjectsWithLanguage(orderedSubjects, selectedClassId, String(selectedYearId));

      setSubjects(enrichedSubjects);
      setStudents(stuRes.data || []);
      setRawGrades(grdRes.data || []);
      if (!silent) {
        setCurrentStudentIndex(0);
      }
    } finally {
      if (currentRequestId === loadRequestIdRef.current) {
        setLoading(false);
      }
    }
  }

  const moveSubject = (index: number, direction: 'up' | 'down', sectionLang?: SubjectLanguage) => {
    if (isReadOnly) return;

    let targetIndex = direction === 'up' ? index - 1 : index + 1;

    if (sectionLang) {
      const step = direction === 'up' ? -1 : 1;
      targetIndex = -1;
      for (let i = index + step; i >= 0 && i < subjects.length; i += step) {
        const lang: SubjectLanguage = subjects[i].language === 'ar' ? 'ar' : 'fr';
        if (lang === sectionLang) {
          targetIndex = i;
          break;
        }
      }
    }

    if (targetIndex < 0 || targetIndex >= subjects.length) return;

    const updated = [...subjects];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);

    setSubjects(updated);

    if (typeof window !== 'undefined' && selectedClassId && selectedYearId) {
      const orderKey = `subject_order:${selectedClassId}:${selectedYearId}`;
      localStorage.setItem(orderKey, JSON.stringify(updated.map((s) => String(s.id))));
    }
  };

  const startEditSubject = (subject: any) => {
    if (isReadOnly) return;
    setEditingSubjectId(String(subject.id));
    setEditSubName(subject.subject_name);
    setEditSubCoeff(String(subject.coefficient));
    setEditSubLang(subject.language === 'ar' ? 'ar' : 'fr');
  };

  const toggleSubjectLanguage = async (subject: any, targetLang: SubjectLanguage) => {
    if (isReadOnly || !selectedClassId || !selectedYearId) return;
    const subId = String(subject.id);

    setLocalLanguageEntry(selectedClassId, String(selectedYearId), subId, targetLang);
    setSubjects((prev) =>
      prev.map((s) => (String(s.id) === subId ? { ...s, language: targetLang } : s))
    );

    const { error } = await offlineWrite({
      table: 'class_subjects',
      action: 'UPDATE',
      payload: { language: targetLang },
      options: { keyColumn: 'id', keyValue: subId },
      cacheKey: `bulletins_subjects:${selectedClassId}:${selectedYearId}`,
    });

    if (error && isMissingColumnError(error, 'language')) {
      setDbMissingLanguageCol(true);
    } else if (!error) {
      setDbMissingLanguageCol(false);
    }
  };

  const saveEditSubject = async (subject: any) => {
    if (isReadOnly || !editSubName.trim() || !selectedClassId || !selectedYearId) return;

    const trimmedName = editSubName.trim();
    const parsedCoeff = parseFloat(editSubCoeff);
    if (isNaN(parsedCoeff) || parsedCoeff <= 0) return;

    const oldName = subject.subject_name;
    const subId = String(subject.id);
    const chosenLang: SubjectLanguage = isFrancoArabic ? editSubLang : (subject.language === 'ar' ? 'ar' : 'fr');

    setLocalLanguageEntry(selectedClassId, String(selectedYearId), subId, chosenLang);

    const optimisticUpdate = () => {
      setSubjects((prev) =>
        prev.map((s) =>
          String(s.id) === subId
            ? { ...s, subject_name: trimmedName, coefficient: parsedCoeff, language: chosenLang }
            : s
        )
      );
    };

    let { error } = await offlineWrite({
      table: 'class_subjects',
      action: 'UPDATE',
      payload: {
        subject_name: trimmedName,
        coefficient: parsedCoeff,
        language: chosenLang,
      },
      options: { keyColumn: 'id', keyValue: subId },
      cacheKey: `bulletins_subjects:${selectedClassId}:${selectedYearId}`,
      optimisticUpdate,
    });

    // Fallback résilient si la colonne "language" n'existe pas encore dans Supabase
    if (error && isMissingColumnError(error, 'language')) {
      setDbMissingLanguageCol(true);
      const retry = await offlineWrite({
        table: 'class_subjects',
        action: 'UPDATE',
        payload: {
          subject_name: trimmedName,
          coefficient: parsedCoeff,
        },
        options: { keyColumn: 'id', keyValue: subId },
        cacheKey: `bulletins_subjects:${selectedClassId}:${selectedYearId}`,
      });
      error = retry.error;
    }

    if (!error) {
      if (oldName !== trimmedName) {
        setRawGrades((prev) =>
          prev.map((g) =>
            g.subject_name === oldName ? { ...g, subject_name: trimmedName } : g
          )
        );
        try {
          await supabase
            .from('student_grades')
            .update({ subject_name: trimmedName })
            .eq('class_id', selectedClassId)
            .eq('subject_name', oldName);
        } catch (err) {
          console.error('Erreur mise à jour nom matière dans les notes :', err);
        }
      }
      setEditingSubjectId(null);
      loadClassData(true);
    }
  };

  const addSubject = async () => {
    if (!selectedClassId || !newSubName.trim() || isReadOnly || !selectedYearId) return;
    const trimmedName = newSubName.trim();
    const parsedCoeff = parseFloat(newSubCoeff) || 1;
    // En mode Classique, une nouvelle matière est toujours Française ('fr').
    // En mode Franco-Arabe, on respecte strictement la section choisie (FR ou AR), même si le nom est en alphabet latin.
    const chosenLang: SubjectLanguage = isFrancoArabic ? newSubLang : 'fr';
    const tempId = `offline-${Date.now()}`;

    const basePayload = {
      class_id: selectedClassId,
      subject_name: trimmedName,
      coefficient: parsedCoeff,
      academic_year_id: selectedYearId,
    };

    const optimisticUpdate = () => {
      setSubjects((prev) => [
        ...prev,
        { id: tempId, ...basePayload, language: chosenLang },
      ]);
    };

    let { error } = await offlineWrite({
      table: 'class_subjects',
      action: 'INSERT',
      payload: { ...basePayload, language: chosenLang },
      cacheKey: `bulletins_subjects:${selectedClassId}:${selectedYearId}`,
      optimisticUpdate,
    });

    if (error && isMissingColumnError(error, 'language')) {
      setDbMissingLanguageCol(true);
      const { data: insertedRows, error: retryErr } = await supabase
        .from('class_subjects')
        .insert([basePayload])
        .select('id');
      error = retryErr;
      if (!retryErr && insertedRows && insertedRows[0]?.id) {
        setLocalLanguageEntry(selectedClassId, String(selectedYearId), String(insertedRows[0].id), chosenLang);
      }
    }

    if (!error) {
      setNewSubName('');
      loadClassData(true);
    }
  };

  const deleteSubject = async (id: string) => {
    if (isReadOnly) return;
    const { error } = await offlineWrite({
      table: 'class_subjects',
      action: 'DELETE',
      payload: {},
      options: { keyColumn: 'id', keyValue: id },
      cacheKey: `bulletins_subjects:${selectedClassId}:${selectedYearId}`,
      optimisticUpdate: () => {
        setSubjects((prev) => prev.filter((s) => String(s.id) !== id));
      }
    });
    if (!error) loadClassData(true);
  };

  const filteredStudentsSaisie = useMemo(() => {
    return students.filter(s => `${s.last_name} ${s.first_name}`.toLowerCase().includes(searchSaisie.toLowerCase()));
  }, [students, searchSaisie]);

  const frenchSubjects = useMemo(
    () => subjects.filter((s) => (s.language === 'ar' ? 'ar' : 'fr') === 'fr'),
    [subjects]
  );

  const arabicSubjects = useMemo(
    () => subjects.filter((s) => s.language === 'ar'),
    [subjects]
  );

  const activeModeSubjects = useMemo(
    () => (isFrancoArabic ? subjects : frenchSubjects),
    [isFrancoArabic, subjects, frenchSubjects]
  );

  const displayedSubjects = useMemo(() => {
    let list = activeModeSubjects;
    if (isFrancoArabic && sectionFilter !== 'all') {
      list = list.filter((s) => (s.language === 'ar' ? 'ar' : 'fr') === sectionFilter);
    }
    if (selectedSubjectFilter !== 'all') {
      list = list.filter((s) => String(s.id) === String(selectedSubjectFilter));
    }
    return list;
  }, [activeModeSubjects, selectedSubjectFilter, isFrancoArabic, sectionFilter]);

  // Une matière est dispensée/exemptée lorsqu'une ligne existe avec grade_value === null ET compo_value === null (ou -1 hérité)
  const isGradeRecordExempt = (gradeRecord: any) => {
    if (!gradeRecord) return false;
    const gVal = gradeRecord.grade_value;
    const cVal = gradeRecord.compo_value;
    if (Number(gVal) === -1 || Number(cVal) === -1) return true;
    return (gVal === null || gVal === undefined) && (cVal === null || cVal === undefined);
  };

  const { bulletinData, classStats } = useMemo<{
    bulletinData: BulletinStudentData[];
    classStats: ClassBulletinStats;
  }>(() => {
    const rawList = students.map(student => {
      let totalPondere = 0;
      let totalCoeffs = 0;
      let totalPointsFr = 0;
      let totalCoeffsFr = 0;
      let totalPointsAr = 0;
      let totalCoeffsAr = 0;

      // En mode Classique, on n'inclut JAMAIS les matières arabes dans le bulletin français
      const effectiveSubjects = isFrancoArabic ? subjects : frenchSubjects;

      const detailNotes: BulletinNoteItem[] = effectiveSubjects.map(sub => {
        const coeff = Number(sub.coefficient) || 1;
        const lang: SubjectLanguage = sub.language === 'ar' ? 'ar' : 'fr';
        const matchingGrade = rawGrades.find(g => g.student_id === student.id && g.subject_name === sub.subject_name);

        if (isGradeRecordExempt(matchingGrade)) {
          return {
            name: sub.subject_name,
            language: lang,
            noteClasse: null,
            noteCompo: null,
            moyenneMatiere: null,
            coeff,
            points: 0,
            isExempt: true
          };
        }

        const noteClasse = matchingGrade && matchingGrade.grade_value !== null ? parseFloat(matchingGrade.grade_value) || 0 : 0;
        const noteCompo = matchingGrade && matchingGrade.compo_value !== null ? parseFloat(matchingGrade.compo_value) || 0 : 0;

        const normClasse = noteClasse / coeff;
        const normCompo = noteCompo / coeff;

        let moyenneMatiere = 0;
        if (isSecondCycle) {
          moyenneMatiere = (normClasse + (normCompo * 2)) / 3;
        } else {
          moyenneMatiere = normCompo;
        }

        const points = moyenneMatiere * coeff;
        totalPondere += points;
        totalCoeffs += coeff;

        if (lang === 'ar') {
          totalPointsAr += points;
          totalCoeffsAr += coeff;
        } else {
          totalPointsFr += points;
          totalCoeffsFr += coeff;
        }

        return {
          name: sub.subject_name,
          language: lang,
          noteClasse,
          noteCompo,
          moyenneMatiere: parseFloat(moyenneMatiere.toFixed(2)),
          coeff,
          points,
          isExempt: false
        };
      });

      const moyenne = totalCoeffs > 0 ? totalPondere / totalCoeffs : 0;
      const moyenneFr = totalCoeffsFr > 0 ? totalPointsFr / totalCoeffsFr : 0;
      const moyenneAr = totalCoeffsAr > 0 ? totalPointsAr / totalCoeffsAr : 0;

      return {
        ...student,
        notes: detailNotes,
        notesFr: detailNotes.filter((n) => n.language === 'fr'),
        notesAr: detailNotes.filter((n) => n.language === 'ar'),
        moyenne: parseFloat(moyenne.toFixed(2)),
        totalPoints: totalPondere,
        totalCoeffs,
        moyenneFr: parseFloat(moyenneFr.toFixed(2)),
        totalPointsFr,
        totalCoeffsFr,
        moyenneAr: parseFloat(moyenneAr.toFixed(2)),
        totalPointsAr,
        totalCoeffsAr,
        rang: 1,
        isExAequo: false,
        rangFr: 1,
        isExAequoFr: false,
        rangAr: 1,
        isExAequoAr: false,
      };
    });

    // Calcul des rangs avec gestion réelle des ex-aequo (1er, 1er ex, 3e...)
    const buildRankMap = (list: typeof rawList, getScore: (s: (typeof rawList)[number]) => number) => {
      const sorted = [...list].sort((a, b) => getScore(b) - getScore(a));
      const scoreCounts = new Map<number, number>();
      sorted.forEach((item) => {
        const sc = getScore(item);
        scoreCounts.set(sc, (scoreCounts.get(sc) || 0) + 1);
      });
      const map = new Map<string, { rank: number; isExAequo: boolean }>();
      let currentRank = 1;
      sorted.forEach((item, idx) => {
        const sc = getScore(item);
        if (idx > 0 && sc !== getScore(sorted[idx - 1])) {
          currentRank = idx + 1;
        }
        map.set(String(item.id), {
          rank: currentRank,
          isExAequo: (scoreCounts.get(sc) || 0) > 1,
        });
      });
      return map;
    };

    const computeSectionStats = (scores: number[]) => {
      if (scores.length === 0) return { avg: 0, highest: 0, lowest: 0 };
      const sum = scores.reduce((acc, v) => acc + v, 0);
      return {
        avg: sum / scores.length,
        highest: Math.max(...scores),
        lowest: Math.min(...scores),
      };
    };

    const globalRankMap = buildRankMap(rawList, (s) => s.moyenne);
    const frRankMap = buildRankMap(rawList, (s) => s.moyenneFr);
    const arRankMap = buildRankMap(rawList, (s) => s.moyenneAr);

    const computedStats: ClassBulletinStats = {
      global: computeSectionStats(rawList.filter((s) => s.totalCoeffs > 0).map((s) => s.moyenne)),
      fr: computeSectionStats(rawList.filter((s) => s.totalCoeffsFr > 0).map((s) => s.moyenneFr)),
      ar: computeSectionStats(rawList.filter((s) => s.totalCoeffsAr > 0).map((s) => s.moyenneAr)),
    };

    const ranked: BulletinStudentData[] = rawList
      .map((s) => {
        const gInfo = globalRankMap.get(String(s.id)) || { rank: 1, isExAequo: false };
        const frInfo = frRankMap.get(String(s.id)) || { rank: 1, isExAequo: false };
        const arInfo = arRankMap.get(String(s.id)) || { rank: 1, isExAequo: false };
        return {
          ...s,
          rang: gInfo.rank,
          isExAequo: gInfo.isExAequo,
          rangFr: frInfo.rank,
          isExAequoFr: frInfo.isExAequo,
          rangAr: arInfo.rank,
          isExAequoAr: arInfo.isExAequo,
        };
      })
      .sort((a, b) => {
        if (isFrancoArabic && !francoArabicCombined) {
          if (a.totalCoeffsFr > 0 || b.totalCoeffsFr > 0) {
            return b.moyenneFr - a.moyenneFr;
          }
          return b.moyenneAr - a.moyenneAr;
        }
        return b.moyenne - a.moyenne;
      });

    return {
      bulletinData: ranked.filter(s => `${s.first_name} ${s.last_name}`.toLowerCase().includes(searchBulletins.toLowerCase())),
      classStats: computedStats,
    };
  }, [students, subjects, frenchSubjects, rawGrades, isSecondCycle, searchBulletins, isFrancoArabic, francoArabicCombined]);

  const getMention = (m: number) => {
    const ratio = m / baseScale;
    if (ratio >= 0.8) return "Très Bien";
    if (ratio >= 0.7) return "Bien";
    if (ratio >= 0.6) return "Assez Bien";
    if (ratio >= 0.5) return "Passable";
    return "Insuffisant";
  };

  const getAppreciation = (note: number | null, isExempt?: boolean) => {
    if (isExempt || note === null) return "Non évalué (Justifié)";
    const ratio = note / baseScale;
    if (ratio >= 0.9) return "Excellent travail";
    if (ratio >= 0.8) return "Très bien";
    if (ratio >= 0.7) return "Bien";
    if (ratio >= 0.6) return "Assez bien";
    if (ratio >= 0.5) return "Passable, des efforts à faire";
    if (ratio >= 0.4) return "Insuffisant, doit travailler plus";
    if (ratio >= 0.25) return "Faible, attention";
    return "Très faible";
  };

  const formatInputDisplayValue = (gradeRecord: any, field: 'grade_value' | 'compo_value') => {
    if (!gradeRecord) return '';
    if (isGradeRecordExempt(gradeRecord)) return '—';
    const rawVal = gradeRecord[field];
    if (rawVal === null || rawVal === undefined || rawVal === '') return '';
    return String(rawVal);
  };

  const waitForImages = async (container: HTMLElement) => {
    const imgs = Array.from(container.querySelectorAll('img'));
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete && img.naturalWidth > 0) {
              resolve();
              return;
            }
            const done = () => resolve();
            img.onload = done;
            img.onerror = done;
            setTimeout(done, 1500);
          })
      )
    );
  };

  const buildStandaloneBulletinHtml = (
    htmlBlocks: string,
    isLandscape: boolean,
    docTitle: string
  ) => {
    const pageSize = isLandscape ? 'A4 landscape' : 'A4 portrait';
    return `<!DOCTYPE html>
      <html lang="fr">
        <head>
          <meta charset="utf-8" />
          <title>${docTitle}</title>
          <style>
            @page {
              size: ${pageSize};
              margin: 0;
            }
            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            html, body {
              margin: 0;
              padding: 0;
              background: #ffffff;
              color: #0f172a;
              font-family: "Inter", "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif;
              line-height: 1.35;
              -webkit-font-smoothing: antialiased;
            }
            table {
              border-collapse: collapse;
            }
            th, td {
              vertical-align: middle;
            }
            img {
              display: block;
            }
          </style>
        </head>
        <body>${htmlBlocks}</body>
      </html>`;
  };

  // IMPRESSION / PDF 100% VECTORIEL NATIF (NETTETE INFINIE SANS PIXELS)
  const printBulletins = (targetStudents: BulletinStudentData[]) => {
    if (targetStudents.length === 0 || typeof window === 'undefined') return;
    const isLandscape = isEffectiveLandscape;
    const htmlBlocks = targetStudents
      .map((student) => {
        const el = document.getElementById(`bulletin-pdf-${student.id}`);
        return el ? el.outerHTML : '';
      })
      .filter(Boolean)
      .join('');

    if (!htmlBlocks) return;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return;
    }

    doc.open();
    doc.write(
      buildStandaloneBulletinHtml(
        htmlBlocks,
        isLandscape,
        `Bulletins - ${school?.name || 'École'} - ${period}`
      )
    );
    doc.close();

    const triggerPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
        }, 1200);
      }
    };

    setTimeout(triggerPrint, 350);
  };

  const inlineAllImages = async (container: HTMLElement) => {
    const imgs = Array.from(container.querySelectorAll('img'));
    await Promise.all(
      imgs.map(async (img) => {
        const src = img.getAttribute('src');
        if (!src || src.startsWith('data:')) return;
        try {
          const res = await fetch(src, { mode: 'cors' });
          const blob = await res.blob();
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(String(reader.result));
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          img.setAttribute('src', dataUrl);
        } catch {
          // Conserver le src d'origine si le fetch CORS échoue
        }
      })
    );
  };

  const renderDomViaNativeSvg = async (
    targetEl: HTMLElement,
    fullWidth: number,
    fullHeight: number,
    scale = 3
  ): Promise<HTMLCanvasElement> => {
    const serializer = new XMLSerializer();
    const serializedHtml = serializer.serializeToString(targetEl);

    const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="${fullWidth}" height="${fullHeight}" viewBox="0 0 ${fullWidth} ${fullHeight}">
      <foreignObject x="0" y="0" width="100%" height="100%">
        <div xmlns="http://www.w3.org/1999/xhtml" style="width:${fullWidth}px;height:${fullHeight}px;margin:0;padding:0;background:#ffffff;color:#0f172a;font-family:'Segoe UI','Helvetica Neue',Helvetica,Arial,sans-serif;line-height:1.35;-webkit-font-smoothing:antialiased;">
          <style>
            * { box-sizing: border-box; }
            table { border-collapse: collapse; }
            th, td { vertical-align: middle; }
            img { display: block; }
          </style>
          ${serializedHtml}
        </div>
      </foreignObject>
    </svg>`;

    const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = (err) => reject(err);
      image.src = svgDataUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(fullWidth * scale);
    canvas.height = Math.round(fullHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Contexte canvas indisponible');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, fullWidth, fullHeight);

    // Vérifier immédiatement que l'export PNG est autorisé (pas de tainting navigateur)
    canvas.toDataURL('image/png');
    return canvas;
  };

  // RENDU PDF TELECHARGEABLE VIA LE MOTEUR NATIF DU NAVIGATEUR (IDENTIQUE AU PIXEL PRES A IMPRIMER)
  // Utilise le même iframe isolé + rendu natif SVG foreignObject 300 DPI (avec fallback html2canvas)
  const renderBulletinCloneToCanvas = async (
    element: HTMLElement,
    isLandscape: boolean,
    html2canvas: any
  ) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-99999px';
    iframe.style.top = '0';
    iframe.style.width = isLandscape ? '297mm' : '210mm';
    iframe.style.height = isLandscape ? '210mm' : '297mm';
    iframe.style.border = '0';
    iframe.style.background = '#ffffff';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    try {
      const iframeDoc = iframe.contentWindow?.document;
      if (!iframeDoc) {
        throw new Error('Impossible de créer le document isolé pour le PDF');
      }

      iframeDoc.open();
      iframeDoc.write(
        buildStandaloneBulletinHtml(
          element.outerHTML,
          isLandscape,
          `Bulletin - ${school?.name || 'École'}`
        )
      );
      iframeDoc.close();

      await new Promise((resolve) => setTimeout(resolve, 100));
      if ((iframeDoc as any).fonts?.ready) {
        try {
          await (iframeDoc as any).fonts.ready;
        } catch { }
      }

      const targetEl = iframeDoc.body.firstElementChild as HTMLElement | null;
      if (!targetEl) {
        throw new Error('Contenu du bulletin introuvable dans le document isolé');
      }

      await inlineAllImages(targetEl);
      await waitForImages(targetEl);

      const fullWidth = targetEl.scrollWidth;
      const fullHeight = targetEl.scrollHeight;
      iframe.style.width = `${fullWidth}px`;
      iframe.style.height = `${fullHeight}px`;

      // 1. Rendu natif navigateur (même moteur Blink que le bouton Imprimer : rowSpan, alignements, polices 100% identiques)
      try {
        return await renderDomViaNativeSvg(targetEl, fullWidth, fullHeight, 3);
      } catch (nativeErr) {
        console.warn('Fallback html2canvas utilisé pour le PDF :', nativeErr);
      }

      // 2. Fallback html2canvas si un navigateur restreint foreignObject
      const canvas = await html2canvas(targetEl, {
        scale: 3,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        logging: false,
        scrollX: 0,
        scrollY: 0,
        width: fullWidth,
        height: fullHeight,
        windowWidth: fullWidth,
        windowHeight: fullHeight,
      });
      return canvas;
    } finally {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }
  };

  const downloadPDF = async (student: BulletinStudentData) => {
    setIsExportingPdf(true);
    try {
      const [{ jsPDF }, html2canvas] = await Promise.all([
        import('jspdf').then(m => ({ jsPDF: (m as any).jsPDF || (m as any).default?.jsPDF || (m as any).default })),
        import('html2canvas').then(m => (m as any).default || m)
      ]);
      const element = document.getElementById(`bulletin-pdf-${student.id}`);
      if (!element) return;
      const isLandscape = isEffectiveLandscape;
      const canvas = await renderBulletinCloneToCanvas(element, isLandscape, html2canvas);
      const imgData = canvas.toDataURL('image/png');
      const pdf = new (jsPDF as any)({
        unit: 'mm',
        format: 'a4',
        orientation: isLandscape ? 'landscape' : 'portrait',
        compress: true,
      });
      const pageWidthMM = pdf.internal.pageSize.getWidth();
      const pageHeightMM = pdf.internal.pageSize.getHeight();
      let pdfW = pageWidthMM;
      let pdfH = (canvas.height * pdfW) / canvas.width;
      if (pdfH > pageHeightMM) {
        const scale = pageHeightMM / pdfH;
        pdfW = pdfW * scale;
        pdfH = pageHeightMM;
      }
      const x = (pageWidthMM - pdfW) / 2;
      const y = 0;
      pdf.addImage(imgData, 'PNG', x, y, pdfW, pdfH, undefined, 'FAST');
      const suffix = isFrancoArabic
        ? `_FrancoArabe_${isLandscape ? 'Paysage' : 'Portrait'}`
        : '';
      const filename = `Bulletin${suffix}_${student.first_name}_${student.last_name}_${period}.pdf`;
      pdf.save(filename);
    } catch (error) {
      console.error('Erreur lors de la génération du PDF :', error);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const downloadAllInOnePDF = async () => {
    if (bulletinData.length === 0) return;
    setIsExportingPdf(true);
    try {
      const [{ jsPDF }, html2canvas] = await Promise.all([
        import('jspdf').then(m => ({ jsPDF: (m as any).jsPDF || (m as any).default?.jsPDF || (m as any).default })),
        import('html2canvas').then(m => (m as any).default || m)
      ]);
      const isLandscape = isEffectiveLandscape;
      const pdf = new (jsPDF as any)({
        unit: 'mm',
        format: 'a4',
        orientation: isLandscape ? 'landscape' : 'portrait',
        compress: true,
      });
      const pageWidthMM = pdf.internal.pageSize.getWidth();
      const pageHeightMM = pdf.internal.pageSize.getHeight();

      for (let i = 0; i < bulletinData.length; i++) {
        const student = bulletinData[i];
        const element = document.getElementById(`bulletin-pdf-${student.id}`);
        if (!element) continue;

        const canvas = await renderBulletinCloneToCanvas(element, isLandscape, html2canvas);
        const imgData = canvas.toDataURL('image/png');

        let renderW = pageWidthMM;
        let renderH = (canvas.height * renderW) / canvas.width;
        if (renderH > pageHeightMM) {
          const scale = pageHeightMM / renderH;
          renderW = renderW * scale;
          renderH = pageHeightMM;
        }
        const x = (pageWidthMM - renderW) / 2;
        const y = 0;

        if (i > 0) pdf.addPage();
        pdf.addImage(imgData, 'PNG', x, y, renderW, renderH, undefined, 'FAST');
      }
      const className = classes.find(c => c.id === selectedClassId)?.name || 'Classe';
      const suffix = isFrancoArabic
        ? `_FrancoArabe_${isLandscape ? 'Paysage' : 'Portrait'}`
        : '';
      pdf.save(`Bulletins_Complets${suffix}_${className}_${period}.pdf`);
    } catch (error) {
      console.error("Erreur lors de la génération du PDF groupé", error);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const flashDeletedFeedback = (keys: string[]) => {
    setDeletedGrades((prev) => {
      const next = new Set(prev);
      keys.forEach((k) => next.add(k));
      return next;
    });
    setTimeout(() => {
      setDeletedGrades((prev) => {
        const next = new Set(prev);
        keys.forEach((k) => next.delete(k));
        return next;
      });
    }, 800);
  };

  const clearSubjectGrade = async (studentId: string, subjectName: string) => {
    if (isReadOnly) return;
    const existingGrade = rawGrades.find(
      (g) =>
        String(g.student_id) === String(studentId) &&
        g.subject_name === subjectName &&
        g.period === period &&
        String(g.academic_year) === String(year)
    );
    if (!existingGrade?.id) return;

    const cacheKey = `bulletins_grades:${selectedClassId}:${period}:${year}`;

    if (String(existingGrade.id).startsWith('temp-')) {
      setRawGrades((prev) => prev.filter((g) => g.id !== existingGrade.id));
    } else {
      const { error } = await offlineWrite({
        table: 'student_grades',
        action: 'DELETE',
        payload: {},
        options: { keyColumn: 'id', keyValue: existingGrade.id },
        cacheKey,
        optimisticUpdate: () => {
          setRawGrades((prev) => prev.filter((g) => g.id !== existingGrade.id));
        },
      });
      if (error) {
        console.error('Erreur DELETE note :', JSON.stringify(error, Object.getOwnPropertyNames(error)));
        return;
      }
    }

    const gradeInput = inputRefs.current[`${studentId}-${subjectName}-grade`];
    const compoInput = inputRefs.current[`${studentId}-${subjectName}-compo`];
    if (gradeInput) gradeInput.value = '';
    if (compoInput) compoInput.value = '';
    setGradesRevision((v) => v + 1);
    flashDeletedFeedback([
      `${studentId}-${subjectName}-grade_value`,
      `${studentId}-${subjectName}-compo_value`,
    ]);
  };

  const clearStudentGrades = async (studentId: string, studentLabel: string) => {
    if (isReadOnly) return;
    const allowedSubjectNames = new Set(displayedSubjects.map((s) => s.subject_name));
    const gradesToDelete = rawGrades.filter(
      (g) =>
        String(g.student_id) === String(studentId) &&
        allowedSubjectNames.has(g.subject_name) &&
        g.period === period &&
        String(g.academic_year) === String(year)
    );

    if (gradesToDelete.length === 0) return;

    const confirmed = window.confirm(
      `Supprimer ${gradesToDelete.length} note(s) enregistrée(s) pour ${studentLabel} (${period}) ?`
    );
    if (!confirmed) return;

    const idsToDelete = gradesToDelete.map((g) => g.id);
    const persistedIds = idsToDelete.filter((id) => !String(id).startsWith('temp-'));

    setRawGrades((prev) => prev.filter((g) => !idsToDelete.includes(g.id)));

    if (persistedIds.length > 0) {
      const { error } = await supabase
        .from('student_grades')
        .delete()
        .in('id', persistedIds);
      if (error) {
        console.error('Erreur suppression notes élève :', error);
        loadClassData(true);
        return;
      }
    }

    gradesToDelete.forEach((g) => {
      const gradeInput = inputRefs.current[`${studentId}-${g.subject_name}-grade`];
      const compoInput = inputRefs.current[`${studentId}-${g.subject_name}-compo`];
      if (gradeInput) gradeInput.value = '';
      if (compoInput) compoInput.value = '';
    });
    setGradesRevision((v) => v + 1);
  };

  const saveGrade = async (
    studentId: string,
    subjectName: string,
    field: 'grade_value' | 'compo_value',
    value: string,
    inputEl?: HTMLInputElement | null
  ) => {
    if (isReadOnly) return;
    const trimmed = value.trim();
    if (trimmed === '—') return;

    const existingGrade = rawGrades.find(
      (g) =>
        String(g.student_id) === String(studentId) &&
        g.subject_name === subjectName &&
        g.period === period &&
        String(g.academic_year) === String(year)
    );

    const gradeKey = `${studentId}-${subjectName}-${field}`;
    const cacheKey = `bulletins_grades:${selectedClassId}:${period}:${year}`;

    // SUPPRESSION D'UNE NOTE DÉJÀ SAISIE LORSQUE LE CHAMP EST VIDÉ
    if (trimmed === '') {
      if (!existingGrade) return;

      const otherField: 'grade_value' | 'compo_value' =
        field === 'grade_value' ? 'compo_value' : 'grade_value';
      const otherFieldHasValue =
        isSecondCycle &&
        !isGradeRecordExempt(existingGrade) &&
        existingGrade[otherField] !== null &&
        existingGrade[otherField] !== undefined &&
        existingGrade[otherField] !== '';

      // Si l'autre note (Classe ou Compo en 2nd cycle) existe encore, on met uniquement ce champ à null
      if (otherFieldHasValue) {
        const currentFieldWasEmpty =
          existingGrade[field] === null || existingGrade[field] === undefined || existingGrade[field] === '';
        if (currentFieldWasEmpty) return;

        const { error } = await offlineWrite({
          table: 'student_grades',
          action: 'UPDATE',
          payload: { [field]: null },
          options: { keyColumn: 'id', keyValue: existingGrade.id },
          cacheKey,
          optimisticUpdate: () => {
            setRawGrades((prev) =>
              prev.map((g) => (g.id === existingGrade.id ? { ...g, [field]: null } : g))
            );
          },
        });

        if (!error) {
          flashDeletedFeedback([gradeKey]);
        } else {
          console.error('Erreur suppression partielle note :', JSON.stringify(error, Object.getOwnPropertyNames(error)));
        }
      } else {
        // Sinon, plus aucune note restante (ou dispense effacée) : on supprime la ligne complète
        if (String(existingGrade.id).startsWith('temp-')) {
          setRawGrades((prev) => prev.filter((g) => g.id !== existingGrade.id));
          flashDeletedFeedback([gradeKey]);
          return;
        }

        const { error } = await offlineWrite({
          table: 'student_grades',
          action: 'DELETE',
          payload: {},
          options: { keyColumn: 'id', keyValue: existingGrade.id },
          cacheKey,
          optimisticUpdate: () => {
            setRawGrades((prev) => prev.filter((g) => g.id !== existingGrade.id));
          },
        });

        if (!error) {
          const otherInputKey =
            field === 'grade_value'
              ? `${studentId}-${subjectName}-compo`
              : `${studentId}-${subjectName}-grade`;
          if (inputRefs.current[otherInputKey]?.value === '—') {
            inputRefs.current[otherInputKey]!.value = '';
          }
          flashDeletedFeedback([gradeKey]);
        } else {
          console.error('Erreur DELETE note :', JSON.stringify(error, Object.getOwnPropertyNames(error)));
        }
      }
      return;
    }

    // Détection du code "000" ou "0000" pour neutraliser la matière (null sur les deux notes)
    const isExemptionCode = /^0{3,}$/.test(trimmed);
    let valToSave: number | null = null;

    if (isExemptionCode) {
      if (inputEl) {
        inputEl.value = '—';
      }
    } else {
      const normalized = trimmed.replace(',', '.');
      const val = parseFloat(normalized);
      const subjectObj = subjects.find((s) => s.subject_name === subjectName);
      const coeff = Number(subjectObj?.coefficient) || 1;
      const maxGrade = baseScale * coeff;

      if (isNaN(val) || val < 0 || val > maxGrade) return;
      valToSave = val;
    }

    const updatePayload = isExemptionCode
      ? { grade_value: null, compo_value: null }
      : { [field]: valToSave };

    if (existingGrade?.id && !String(existingGrade.id).startsWith('temp-')) {
      const { error } = await offlineWrite({
        table: 'student_grades',
        action: 'UPDATE',
        payload: updatePayload,
        options: { keyColumn: 'id', keyValue: existingGrade.id },
        cacheKey: cacheKey,
        optimisticUpdate: () => {
          setRawGrades((prev) =>
            prev.map((g) => (g.id === existingGrade.id ? { ...g, ...updatePayload } : g))
          );
        },
      });

      if (!error) {
        setSavedGrades((prev) => new Set(prev).add(gradeKey));
        setTimeout(() => {
          setSavedGrades((prev) => {
            const next = new Set(prev);
            next.delete(gradeKey);
            return next;
          });
        }, 800);
      } else {
        console.error('Erreur UPDATE note :', JSON.stringify(error, Object.getOwnPropertyNames(error)));
      }
    } else {
      const newGradePayload: any = {
        student_id: studentId,
        class_id: selectedClassId,
        subject_name: subjectName,
        period: period,
        academic_year: year,
        academic_year_id: selectedYearId,
        ...updatePayload,
      };

      if (school?.id) {
        newGradePayload.school_id = school.id;
      }

      const tempId = `temp-${Date.now()}`;

      const { error } = await offlineWrite({
        table: 'student_grades',
        action: 'INSERT',
        payload: [newGradePayload],
        cacheKey: cacheKey,
        optimisticUpdate: () => {
          setRawGrades((prev) => [...prev, { id: tempId, ...newGradePayload }]);
        },
      });

      if (!error) {
        setSavedGrades((prev) => new Set(prev).add(gradeKey));
        setTimeout(() => {
          setSavedGrades((prev) => {
            const next = new Set(prev);
            next.delete(gradeKey);
            return next;
          });
        }, 800);
        loadClassData(true);
      } else {
        console.error('Erreur INSERT note :', JSON.stringify(error, Object.getOwnPropertyNames(error)));
      }
    }
  };

  const handleMatrixKeyDown = (
    e: React.KeyboardEvent,
    studentIdx: number,
    subIdx: number,
    field: 'grade' | 'compo'
  ) => {
    const numStudents = filteredStudentsSaisie.length;
    const numSubjects = displayedSubjects.length;

    let targetStudentIdx = studentIdx;
    let targetSubIdx = subIdx;
    let targetField = field;

    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      if (studentIdx < numStudents - 1) {
        targetStudentIdx = studentIdx + 1;
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (studentIdx > 0) {
        targetStudentIdx = studentIdx - 1;
      }
    } else if (e.key === 'ArrowRight' || (e.key === 'Tab' && !e.shiftKey)) {
      if (e.key === 'ArrowRight') e.preventDefault();
      if (isSecondCycle && field === 'grade') {
        targetField = 'compo';
      } else if (subIdx < numSubjects - 1) {
        targetSubIdx = subIdx + 1;
        targetField = isSecondCycle ? 'grade' : 'compo';
      }
    } else if (e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey)) {
      if (e.key === 'ArrowLeft') e.preventDefault();
      if (isSecondCycle && field === 'compo') {
        targetField = 'grade';
      } else if (subIdx > 0) {
        targetSubIdx = subIdx - 1;
        targetField = isSecondCycle ? 'compo' : 'compo';
      }
    } else {
      return;
    }

    const nextStudent = filteredStudentsSaisie[targetStudentIdx];
    const nextSub = displayedSubjects[targetSubIdx];
    if (nextStudent && nextSub) {
      const targetKey = `${nextStudent.id}-${nextSub.subject_name}-${targetField}`;
      inputRefs.current[targetKey]?.focus();
      inputRefs.current[targetKey]?.select();
    }
  };

  const activeMobileStudent = filteredStudentsSaisie[currentStudentIndex];

  return (
    <div className="w-full text-slate-900 font-sans antialiased pb-24">

      {/* 1. EN-TÊTE ÉPURÉ */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-3 border-b border-slate-200/80 pb-5 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">

          <div className="flex items-center gap-3">
            <input
              ref={logoFileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleLogoUpload}
              className="hidden"
            />
            <div className="relative group shrink-0">
              {loadingSchool ? (
                <div className="w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 animate-pulse">
                  <BarChart3 size={20} />
                </div>
              ) : effectiveLogoSrc ? (
                <button
                  type="button"
                  onClick={() => !isReadOnly && logoFileInputRef.current?.click()}
                  title="Changer le logo de l'école (apparaît sur les bulletins)"
                  className="w-11 h-11 rounded-xl bg-white border border-slate-200 p-1 flex items-center justify-center overflow-hidden hover:border-blue-500 transition cursor-pointer"
                >
                  <img src={effectiveLogoSrc} alt="Logo" className="w-full h-full object-contain" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => !isReadOnly && logoFileInputRef.current?.click()}
                  title="Uploader le logo de l'école"
                  className="w-11 h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center font-bold transition cursor-pointer"
                >
                  <BarChart3 size={20} />
                </button>
              )}
            </div>

            <div>
              <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Bulletins de Notes</span>
                {!isReadOnly && (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => logoFileInputRef.current?.click()}
                      disabled={isUploadingLogo}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-700 text-[10px] font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      {isUploadingLogo ? <Loader2 size={11} className="animate-spin" /> : <Upload size={11} />}
                      <span>{effectiveLogoSrc ? 'Changer logo' : 'Ajouter logo'}</span>
                    </button>
                    {effectiveLogoSrc && (
                      <button
                        type="button"
                        onClick={handleRemoveLogo}
                        title="Retirer le logo"
                        className="p-0.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={openSchoolModal}
                      title="Modifier les informations de l'école affichées sur les bulletins"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-700 text-[10px] font-bold transition cursor-pointer"
                    >
                      <Building2 size={11} />
                      <span>Infos école</span>
                    </button>
                  </div>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 capitalize">
                {school?.name || 'Gestion des Évaluations'}
              </h1>
              {logoFeedback && (
                <p className="text-[11px] font-bold text-emerald-600 mt-0.5">{logoFeedback}</p>
              )}
            </div>
          </div>

          {/* Onglets de contrôle */}
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 self-start sm:self-auto shadow-xs">
            {[
              { id: 'saisie', icon: PenTool, label: 'Saisie Notes' },
              { id: 'resultats', icon: Trophy, label: 'Bulletins' },
              { id: 'config', icon: Settings, label: 'Matières' },
            ].map(item => (
              <button
                key={item.id}
                onClick={() => setTab(item.id as any)}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${tab === item.id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
              >
                <item.icon size={14} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>

        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">

        {/* 2. BARRE DE SÉLECTION CLASSE, PÉRIODE & OPTIONS BULLETIN */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500 block">Classe</label>
              <select
                onChange={(e) => setSelectedClassId(e.target.value)}
                value={selectedClassId}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs text-slate-800 outline-none focus:bg-white focus:border-blue-600 transition cursor-pointer"
              >
                <option value="">Sélectionner une classe...</option>
                {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500 block">Période d'évaluation</label>
              <select
                onChange={(e) => setPeriod(e.target.value)}
                value={period}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs text-slate-800 outline-none focus:bg-white focus:border-blue-600 transition cursor-pointer"
              >
                <option>1er Trimestre</option>
                <option>2e Trimestre</option>
                <option>3e Trimestre</option>
                <option>Examen Final</option>
                <option>composition du mois de janvier</option>
                <option>composition du mois de février</option>
                <option>composition du mois de mars</option>
                <option>composition du mois d'avril</option>
                <option>composition du mois de mai</option>
                <option>composition du mois de juin</option>
                <option>composition du mois de juillet</option>
                <option>composition du mois d'août</option>
                <option>composition du mois de septembre</option>
                <option>composition du mois d'octobre</option>
                <option>composition du mois de novembre</option>
                <option>composition du mois de décembre</option>
              </select>
            </div>
          </div>

          {/* OPTIONS FORMAT BULLETIN : CLASSIQUE VS FRANCO-ARABE + ORIENTATION + CALCUL */}
          <div className="pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex items-center gap-1.5 text-slate-500 shrink-0">
                <Languages size={14} className="text-blue-600" />
                <span className="text-[11px] font-bold uppercase tracking-wider">Modèle :</span>
              </div>

              <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-start">
                <button
                  type="button"
                  onClick={() => persistBulletinOptions('classic', francoArabicCombined, francoArabicOrientation)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${!isFrancoArabic
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                    }`}
                >
                  Classique
                </button>
                <button
                  type="button"
                  onClick={() => persistBulletinOptions('franco_arabic', francoArabicCombined, francoArabicOrientation)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${isFrancoArabic
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                    }`}
                >
                  <Languages size={13} />
                  <span>Franco-Arabe</span>
                </button>
              </div>
            </div>

            {isFrancoArabic && (
              <div className="flex flex-wrap items-center gap-3">
                {/* Choix Orientation Paysage vs Portrait dédié */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 shrink-0">
                    Format :
                  </span>
                  <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-start">
                    <button
                      type="button"
                      onClick={() => persistBulletinOptions('franco_arabic', francoArabicCombined, 'landscape')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${francoArabicOrientation === 'landscape'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                        }`}
                    >
                      <Columns2 size={13} />
                      <span>Paysage</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => persistBulletinOptions('franco_arabic', francoArabicCombined, 'portrait')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${francoArabicOrientation === 'portrait'
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                        }`}
                    >
                      <RectangleVertical size={13} />
                      <span>Portrait</span>
                    </button>
                  </div>
                </div>

                {/* Choix Calcul Séparés vs Rassemblés */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex items-center gap-1 text-slate-500 shrink-0">
                    <Calculator size={13} className="text-emerald-600" />
                    <span className="text-[11px] font-bold uppercase tracking-wider">Calcul :</span>
                  </div>

                  <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-start">
                    <button
                      type="button"
                      onClick={() => persistBulletinOptions('franco_arabic', false, francoArabicOrientation)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${!francoArabicCombined
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                        }`}
                    >
                      Séparés
                    </button>
                    <button
                      type="button"
                      onClick={() => persistBulletinOptions('franco_arabic', true, francoArabicOrientation)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${francoArabicCombined
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                        }`}
                    >
                      Rassemblés
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {!selectedClassId && (
          <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-12 text-center">
            <BarChart3 className="mx-auto text-slate-300 mb-2" size={28} />
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Sélectionnez une classe ci-dessus pour gérer les notes et bulletins.
            </p>
          </div>
        )}

        {/* ========================================================== */}
        {/* ONGLET 1 : SAISIE DES NOTES OPTIMISÉE (PC MATRICE + MOBILE) */}
        {/* ========================================================== */}
        {tab === 'saisie' && selectedClassId && (
          <div className={isExpanded ? 'fixed inset-0 z-[100] w-screen h-screen bg-white p-4 sm:p-6 overflow-y-auto space-y-4' : 'space-y-4'}>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold" size={15} />
                <input
                  type="text"
                  value={searchSaisie}
                  onChange={(e) => setSearchSaisie(e.target.value)}
                  placeholder="Filtrer un élève par nom ou prénom..."
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs text-slate-900 outline-none focus:bg-white focus:border-blue-600 transition"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden lg:inline-block text-[10px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1.5 rounded-lg">
                  Videz une case pour supprimer • Tapez <strong className="text-slate-800">000</strong> pour dispenser (—)
                </span>

                {isFrancoArabic && (
                  <div className="inline-flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-xl">
                    {[
                      { id: 'all', label: 'Toutes' },
                      { id: 'fr', label: `FR (${frenchSubjects.length})` },
                      { id: 'ar', label: `AR (${arabicSubjects.length})` },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSectionFilter(opt.id as 'all' | SubjectLanguage);
                          setSelectedSubjectFilter('all');
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${sectionFilter === opt.id
                            ? opt.id === 'ar'
                              ? 'bg-emerald-600 text-white'
                              : opt.id === 'fr'
                                ? 'bg-blue-600 text-white'
                                : 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-500 hover:text-slate-800'
                          }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                <Filter size={14} className="text-slate-400 shrink-0 hidden sm:block" />
                <select
                  value={selectedSubjectFilter}
                  onChange={(e) => setSelectedSubjectFilter(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-blue-600 transition cursor-pointer"
                >
                  <option value="all">Toutes les matières ({activeModeSubjects.length})</option>
                  {activeModeSubjects
                    .filter((s) => !isFrancoArabic || sectionFilter === 'all' || (s.language === 'ar' ? 'ar' : 'fr') === sectionFilter)
                    .map(s => (
                      <option key={s.id} value={s.id}>
                        {isFrancoArabic ? `[${s.language === 'ar' ? 'AR' : 'FR'}] ` : ''}{s.subject_name}
                      </option>
                    ))}
                </select>

                <button
                  type="button"
                  onClick={() => setIsExpanded(!isExpanded)}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition shadow-xs shrink-0"
                  title={isExpanded ? "Réduire l'affichage" : "Agrandir en plein écran"}
                >
                  {isExpanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                  <span className="hidden sm:inline">{isExpanded ? 'Réduire' : 'Agrandir'}</span>
                </button>
              </div>
            </div>

            {loading ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-16 shadow-xs flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="animate-spin text-blue-600" size={32} />
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                    Chargement des notes...
                  </p>
                  <p className="text-[11px] font-medium text-slate-400 mt-1">
                    Récupération des évaluations pour « {period} »
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* VUE TABLETTE & PC : MATRICE SPREADSHEET PRO AVEC NAVIGATION FLÈCHES/ENTRÉE */}
                <div
                  key={`matrix-${selectedClassId}-${period}-${year}-${gradesRevision}`}
                  className={`hidden md:block bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs ${isExpanded ? 'border-2 border-blue-600/40' : ''}`}
                >
                  {filteredStudentsSaisie.length === 0 ? (
                    <div className="p-12 text-center text-xs font-bold text-slate-400">
                      Aucun élève trouvé dans cette classe.
                    </div>
                  ) : (
                    <div className={`overflow-x-auto relative ${isExpanded ? 'max-h-[calc(100vh-160px)]' : 'max-h-[600px]'}`}>
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="sticky top-0 z-20 bg-slate-50 text-slate-500 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
                          <tr>
                            <th className="py-3 px-4 sticky left-0 bg-slate-50 z-30 min-w-[200px] border-r border-slate-200">
                              Élève
                            </th>
                            {displayedSubjects.map(sub => {
                              const coeff = Number(sub.coefficient) || 1;
                              const maxSubjectGrade = baseScale * coeff;
                              const isArabicSub = sub.language === 'ar';
                              return (
                                <th key={sub.id} className="py-2.5 px-3 text-center border-r border-slate-200 min-w-[130px]" colSpan={isSecondCycle ? 2 : 1}>
                                  <div className="flex items-center justify-center gap-1.5">
                                    {isFrancoArabic && (
                                      <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase ${isArabicSub ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'
                                        }`}>
                                        {isArabicSub ? 'AR' : 'FR'}
                                      </span>
                                    )}
                                    <div className="font-extrabold text-slate-900 truncate">{sub.subject_name}</div>
                                  </div>
                                  <span className={`text-[9px] font-semibold ${isFrancoArabic && isArabicSub ? 'text-emerald-600' : 'text-blue-600'}`}>
                                    Coeff. {coeff} • /{maxSubjectGrade}
                                  </span>
                                </th>
                              );
                            })}
                          </tr>
                          {isSecondCycle && (
                            <tr className="bg-slate-100/60 text-[9px] text-slate-500 border-b border-slate-200">
                              <th className="py-1 px-4 sticky left-0 bg-slate-100 z-30 border-r border-slate-200"></th>
                              {displayedSubjects.map(sub => (
                                <Fragment key={`sub-cols-${sub.id}`}>
                                  <th className="py-1 text-center font-bold">Classe</th>
                                  <th className="py-1 text-center font-bold border-r border-slate-200 text-blue-700">Compo</th>
                                </Fragment>
                              ))}
                            </tr>
                          )}
                        </thead>

                        <tbody className="divide-y divide-slate-100 font-medium">
                          {filteredStudentsSaisie.map((student, studentIdx) => {
                            const hasAnyDisplayedGrade = displayedSubjects.some((sub) =>
                              rawGrades.some((g) => g.student_id === student.id && g.subject_name === sub.subject_name)
                            );
                            return (
                              <tr key={student.id} className="hover:bg-slate-50/70 transition-colors group">

                                <td className="py-2.5 px-4 font-bold text-slate-900 sticky left-0 bg-white z-10 border-r border-slate-100 shadow-[1px_0_0_rgba(0,0,0,0.05)]">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="capitalize block truncate">{student.last_name} {student.first_name}</span>
                                    {!isReadOnly && hasAnyDisplayedGrade && (
                                      <button
                                        type="button"
                                        onClick={() => clearStudentGrades(student.id, `${student.last_name} ${student.first_name}`)}
                                        title="Effacer les notes de cet élève"
                                        className="p-1 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded-md opacity-70 group-hover:opacity-100 transition shrink-0 cursor-pointer"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    )}
                                  </div>
                                </td>

                                {displayedSubjects.map((sub, subIdx) => {
                                  const grade = rawGrades.find(g => g.student_id === student.id && g.subject_name === sub.subject_name);
                                  const keyClasse = `${student.id}-${sub.subject_name}-grade_value`;
                                  const keyCompo = `${student.id}-${sub.subject_name}-compo_value`;
                                  const isExempt = isGradeRecordExempt(grade);

                                  return (
                                    <Fragment key={`${student.id}-${sub.id}-${period}`}>
                                      {isSecondCycle && (
                                        <td className="p-1.5 text-center">
                                          <input
                                            ref={(el) => {
                                              if (el) inputRefs.current[`${student.id}-${sub.subject_name}-grade`] = el;
                                            }}
                                            type="text"
                                            inputMode="decimal"
                                            disabled={isReadOnly}
                                            defaultValue={formatInputDisplayValue(grade, 'grade_value')}
                                            onFocus={(e) => {
                                              e.target.select();
                                            }}
                                            onBlur={(e) => saveGrade(student.id, sub.subject_name, 'grade_value', e.target.value, e.target)}
                                            onKeyDown={(e) => handleMatrixKeyDown(e, studentIdx, subIdx, 'grade')}
                                            className={`w-14 h-8 text-center font-bold text-xs rounded-lg border outline-none transition disabled:opacity-50 ${savedGrades.has(keyClasse)
                                                ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                                                : deletedGrades.has(keyClasse)
                                                  ? 'border-rose-400 bg-rose-50 text-rose-700'
                                                  : isExempt
                                                    ? 'border-amber-300 bg-amber-50/70 text-amber-800'
                                                    : 'border-slate-200 bg-slate-50/60 focus:bg-white focus:border-blue-600'
                                              }`}
                                            placeholder="—"
                                          />
                                        </td>
                                      )}

                                      <td className="p-1.5 text-center border-r border-slate-200">
                                        <input
                                          ref={(el) => {
                                            if (el) inputRefs.current[`${student.id}-${sub.subject_name}-compo`] = el;
                                          }}
                                          type="text"
                                          inputMode="decimal"
                                          disabled={isReadOnly}
                                          defaultValue={formatInputDisplayValue(grade, 'compo_value')}
                                          onFocus={(e) => {
                                            e.target.select();
                                          }}
                                          onBlur={(e) => saveGrade(student.id, sub.subject_name, 'compo_value', e.target.value, e.target)}
                                          onKeyDown={(e) => handleMatrixKeyDown(e, studentIdx, subIdx, 'compo')}
                                          className={`w-14 h-8 text-center font-bold text-xs rounded-lg border outline-none transition disabled:opacity-50 ${savedGrades.has(keyCompo)
                                              ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                                              : deletedGrades.has(keyCompo)
                                                ? 'border-rose-400 bg-rose-50 text-rose-700'
                                                : isExempt
                                                  ? 'border-amber-300 bg-amber-50/70 text-amber-800'
                                                  : 'border-slate-200 bg-blue-50/40 text-blue-900 focus:bg-white focus:border-blue-600'
                                            }`}
                                          placeholder="—"
                                        />
                                      </td>
                                    </Fragment>
                                  );
                                })}

                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* VUE MOBILE : FICHE FLUIDE ET CLAVIER OPTIMISÉ */}
                <div
                  key={`mobile-${selectedClassId}-${period}-${year}-${activeMobileStudent?.id || 'none'}-${gradesRevision}`}
                  className="md:hidden space-y-4"
                >
                  {filteredStudentsSaisie.length === 0 ? (
                    <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-xs font-bold text-slate-400">
                      Aucun élève trouvé
                    </div>
                  ) : activeMobileStudent && (
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">

                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs uppercase">
                            {activeMobileStudent.first_name?.[0]}{activeMobileStudent.last_name?.[0]}
                          </div>
                          <div>
                            <h3 className="text-sm font-extrabold text-slate-900 capitalize leading-tight">
                              {activeMobileStudent.first_name} {activeMobileStudent.last_name}
                            </h3>
                            <span className="text-[10px] text-slate-400 font-bold block">
                              Élève {currentStudentIndex + 1} sur {filteredStudentsSaisie.length}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setCurrentStudentIndex(Math.max(0, currentStudentIndex - 1))}
                            disabled={currentStudentIndex === 0}
                            className="p-2 border border-slate-200 rounded-lg text-slate-600 disabled:opacity-30"
                          >
                            <ChevronLeft size={16} />
                          </button>
                          <button
                            onClick={() => setCurrentStudentIndex(Math.min(filteredStudentsSaisie.length - 1, currentStudentIndex + 1))}
                            disabled={currentStudentIndex === filteredStudentsSaisie.length - 1}
                            className="p-2 border border-slate-200 rounded-lg text-slate-600 disabled:opacity-30"
                          >
                            <ChevronRight size={16} />
                          </button>
                        </div>
                      </div>

                      <p className="text-[10px] font-bold text-slate-500 bg-slate-50 border border-slate-200/80 px-3 py-1.5 rounded-lg text-center">
                        Videz un champ ou appuyez sur la corbeille pour supprimer • <strong className="text-slate-800">000</strong> = dispensé
                      </p>

                      <div className="space-y-3">
                        {displayedSubjects.map(sub => {
                          const grade = rawGrades.find(g => g.student_id === activeMobileStudent.id && g.subject_name === sub.subject_name);
                          const coeff = Number(sub.coefficient) || 1;
                          const maxSubjectGrade = baseScale * coeff;
                          const isExempt = isGradeRecordExempt(grade);

                          return (
                            <div key={`${sub.id}-${period}`} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                              <div className="flex justify-between items-center gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {isFrancoArabic && (
                                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${sub.language === 'ar' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'
                                      }`}>
                                      {sub.language === 'ar' ? 'AR' : 'FR'}
                                    </span>
                                  )}
                                  <span className="text-xs font-bold text-slate-800 truncate">{sub.subject_name}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${isFrancoArabic && sub.language === 'ar'
                                      ? 'text-emerald-700 bg-emerald-50'
                                      : 'text-blue-600 bg-blue-50'
                                    }`}>
                                    Coeff. {coeff} • /{maxSubjectGrade}
                                  </span>
                                  {!isReadOnly && grade && (
                                    <button
                                      type="button"
                                      onClick={() => clearSubjectGrade(activeMobileStudent.id, sub.subject_name)}
                                      title="Supprimer cette note"
                                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="flex gap-2.5">
                                {isSecondCycle && (
                                  <div className="flex-1">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                                      Classe /{maxSubjectGrade}
                                    </label>
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      disabled={isReadOnly}
                                      defaultValue={formatInputDisplayValue(grade, 'grade_value')}
                                      onFocus={(e) => {
                                        e.target.select();
                                      }}
                                      onBlur={(e) => saveGrade(activeMobileStudent.id, sub.subject_name, 'grade_value', e.target.value, e.target)}
                                      className={`w-full h-11 border text-center font-bold text-base rounded-lg outline-none focus:border-blue-600 disabled:opacity-50 ${isExempt
                                          ? 'bg-amber-50/70 border-amber-300 text-amber-800'
                                          : 'bg-white border-slate-300 text-slate-900'
                                        }`}
                                      placeholder="—"
                                    />
                                  </div>
                                )}

                                <div className="flex-1">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                                    {isSecondCycle ? `Composition /${maxSubjectGrade}` : `Note d'examen /${maxSubjectGrade}`}
                                  </label>
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    disabled={isReadOnly}
                                    defaultValue={formatInputDisplayValue(grade, 'compo_value')}
                                    onFocus={(e) => {
                                      e.target.select();
                                    }}
                                    onBlur={(e) => saveGrade(activeMobileStudent.id, sub.subject_name, 'compo_value', e.target.value, e.target)}
                                    className={`w-full h-11 border text-center font-bold text-base rounded-lg outline-none focus:border-blue-600 disabled:opacity-50 ${isExempt
                                        ? 'bg-amber-50/70 border-amber-300 text-amber-800'
                                        : 'bg-white border-slate-300 text-blue-600'
                                      }`}
                                    placeholder="—"
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <button
                        onClick={() => setCurrentStudentIndex(Math.min(filteredStudentsSaisie.length - 1, currentStudentIndex + 1))}
                        disabled={currentStudentIndex === filteredStudentsSaisie.length - 1}
                        className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 disabled:opacity-40"
                      >
                        <span>Passer à l'élève suivant</span>
                        <ArrowRight size={15} />
                      </button>

                    </div>
                  )}
                </div>
              </>
            )}

          </div>
        )}

        {/* ======================================================== */}
        {/* ONGLET 2 : RESULTATS & BULLETINS                         */}
        {/* ======================================================== */}
        {tab === 'resultats' && selectedClassId && (
          <div className="space-y-6">
            {loading ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-16 shadow-xs flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="animate-spin text-blue-600" size={32} />
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                    Calcul des bulletins...
                  </p>
                  <p className="text-[11px] font-medium text-slate-400 mt-1">
                    Délibération en cours pour « {period} »
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      {bulletinData.length} bulletin{bulletinData.length > 1 ? 's' : ''} délibéré{bulletinData.length > 1 ? 's' : ''}
                    </span>
                    <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-lg border ${isFrancoArabic
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-blue-50 text-blue-700 border-blue-200'
                      }`}>
                      {isFrancoArabic
                        ? `Franco-Arabe • ${isEffectiveLandscape ? 'Paysage' : 'Portrait'} (${francoArabicCombined ? 'Combiné' : 'Séparé'})`
                        : 'Classique • Portrait'}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                      <input
                        type="text"
                        value={searchBulletins}
                        onChange={(e) => setSearchBulletins(e.target.value)}
                        placeholder="Rechercher un élève..."
                        className="w-full sm:w-48 pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-600 transition"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => printBulletins(bulletinData)}
                      disabled={bulletinData.length === 0}
                      title="Impression ou Enregistrer en PDF 100% vectoriel ultra net"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-xl text-xs font-bold transition disabled:opacity-40 shadow-xs cursor-pointer"
                    >
                      <Printer size={14} className="text-blue-600" />
                      <span>Imprimer (Vectoriel)</span>
                    </button>
                    <button
                      onClick={downloadAllInOnePDF}
                      disabled={isExportingPdf || bulletinData.length === 0}
                      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 text-white rounded-xl text-xs font-bold transition disabled:opacity-40 shadow-xs cursor-pointer ${isFrancoArabic
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-blue-600 hover:bg-blue-700'
                        }`}
                    >
                      <Download size={14} />
                      <span>
                        {isExportingPdf
                          ? 'Génération HD...'
                          : isFrancoArabic
                            ? `PDF HD (${isEffectiveLandscape ? 'Paysage' : 'Portrait'})`
                            : 'Télécharger tous (PDF HD)'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {bulletinData.map((s) => (
                    <div key={s.id} className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
                      <div className="flex justify-between items-start gap-2 border-b border-slate-100 pb-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-extrabold text-slate-900 capitalize truncate">
                            {s.first_name} {s.last_name}
                          </h3>
                        </div>
                        {!isFrancoArabic ? (
                          <span className="text-xs font-black px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 border border-blue-100 shrink-0">
                            Rang : {formatRankFr(s.rang, s.isExAequo)} / {students.length}
                          </span>
                        ) : francoArabicCombined ? (
                          <span className="text-xs font-black px-2.5 py-1 rounded-md bg-slate-900 text-white shrink-0">
                            Rang Global : {formatRankFr(s.rang, s.isExAequo)} / {students.length}
                          </span>
                        ) : (
                          <span className="text-[10px] font-black uppercase px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                            {isEffectiveLandscape ? '2 Volets • Paysage' : 'Bilingue • Portrait'}
                          </span>
                        )}
                      </div>

                      {!isFrancoArabic ? (
                        <>
                          <div className="grid grid-cols-2 gap-3 text-center">
                            <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl">
                              <span className="text-[10px] font-bold text-slate-400 uppercase block">Moyenne Générale</span>
                              <span className="text-2xl font-black text-blue-600 mt-0.5 block">
                                {s.moyenne} <span className="text-xs font-normal text-slate-400">/{baseScale}</span>
                              </span>
                            </div>

                            <div className={`p-3 rounded-xl border flex flex-col justify-center ${s.moyenne >= (isSecondCycle ? 10 : 5)
                                ? 'bg-emerald-50/50 border-emerald-200 text-emerald-800'
                                : 'bg-rose-50/50 border-rose-200 text-rose-800'
                              }`}>
                              <span className="text-[10px] font-bold uppercase block opacity-70">Mention</span>
                              <span className="text-sm font-black mt-0.5 block">{getMention(s.moyenne)}</span>
                            </div>
                          </div>

                          <div className="max-h-[140px] overflow-y-auto space-y-1.5 divide-y divide-slate-100">
                            {s.notes.map((n: any) => (
                              <div key={n.name} className="flex justify-between items-center pt-1.5 text-xs">
                                <span className="font-semibold text-slate-700 truncate pr-2">{n.name}</span>
                                <span className={`font-bold ${n.isExempt ? 'text-slate-400' : 'text-slate-900'}`}>
                                  {n.isExempt ? '—' : n.moyenneMatiere}
                                </span>
                              </div>
                            ))}
                          </div>
                        </>
                      ) : (
                        <>
                          {/* DEUX VOLETS FR / AR CÔTE À CÔTE DANS LA CARTE APERÇU */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {/* Volet Français */}
                            <div className="p-3.5 rounded-xl bg-blue-50/40 border border-blue-100 space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black uppercase tracking-wider text-blue-700">
                                  Section Français
                                </span>
                                <span className="text-[10px] font-black px-2 py-0.5 rounded bg-white text-blue-700 border border-blue-100">
                                  Rang {s.totalCoeffsFr > 0 ? formatRankFr(s.rangFr, s.isExAequoFr) : '—'}/{students.length}
                                </span>
                              </div>
                              <div className="flex items-baseline justify-between">
                                <span className="text-xl font-black text-blue-600">
                                  {s.totalCoeffsFr > 0 ? s.moyenneFr : '—'}
                                  <span className="text-[11px] font-normal text-slate-400">/{baseScale}</span>
                                </span>
                                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded ${s.totalCoeffsFr === 0
                                    ? 'bg-slate-100 text-slate-500'
                                    : s.moyenneFr >= (isSecondCycle ? 10 : 5)
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-rose-100 text-rose-700'
                                  }`}>
                                  {s.totalCoeffsFr > 0 ? getMention(s.moyenneFr) : 'Non évalué'}
                                </span>
                              </div>
                              <div className="max-h-[96px] overflow-y-auto space-y-1 border-t border-blue-100/80 pt-2">
                                {s.notesFr.length === 0 ? (
                                  <p className="text-[11px] text-slate-400 italic">Aucune matière FR</p>
                                ) : (
                                  s.notesFr.map((n) => (
                                    <div key={n.name} className="flex justify-between items-center text-[11px]">
                                      <span className="font-semibold text-slate-700 truncate pr-2">{n.name}</span>
                                      <span className={`font-bold ${n.isExempt ? 'text-slate-400' : 'text-slate-900'}`}>
                                        {n.isExempt ? '—' : n.moyenneMatiere}
                                      </span>
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>

                            {/* Volet Arabe */}
                            <div className="p-3.5 rounded-xl bg-emerald-50/40 border border-emerald-100 space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                                  Section Arabe
                                </span>
                                <span className="text-[10px] font-black px-2 py-0.5 rounded bg-white text-emerald-700 border border-emerald-100">
                                  Rang {s.totalCoeffsAr > 0 ? formatRankFr(s.rangAr, s.isExAequoAr) : '—'}/{students.length}
                                </span>
                              </div>
                              <div className="flex items-baseline justify-between">
                                <span className="text-xl font-black text-emerald-600">
                                  {s.totalCoeffsAr > 0 ? s.moyenneAr : '—'}
                                  <span className="text-[11px] font-normal text-slate-400">/{baseScale}</span>
                                </span>
                                <span dir="rtl" className={`text-[10px] font-extrabold px-2 py-0.5 rounded ${s.totalCoeffsAr === 0
                                    ? 'bg-slate-100 text-slate-500'
                                    : s.moyenneAr >= (isSecondCycle ? 10 : 5)
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-rose-100 text-rose-700'
                                  }`}>
                                  {s.totalCoeffsAr > 0 ? getArabicMention(s.moyenneAr, baseScale) : 'غير مقيم'}
                                </span>
                              </div>
                              <div className="max-h-[96px] overflow-y-auto space-y-1 border-t border-emerald-100/80 pt-2">
                                {s.notesAr.length === 0 ? (
                                  <p className="text-[11px] text-slate-400 italic">Aucune matière AR</p>
                                ) : (
                                  s.notesAr.map((n) => (
                                    <div key={n.name} className="flex justify-between items-center text-[11px]">
                                      <span className="font-semibold text-slate-700 truncate pr-2">{n.name}</span>
                                      <span className={`font-bold ${n.isExempt ? 'text-slate-400' : 'text-slate-900'}`}>
                                        {n.isExempt ? '—' : n.moyenneMatiere}
                                      </span>
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Bandeau Combiné si l'option "Calculs rassemblés" est activée */}
                          {francoArabicCombined && (
                            <div className="p-3 rounded-xl bg-slate-900 text-white flex items-center justify-between gap-3">
                              <div>
                                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">
                                  Moyenne Générale Combinée (FR + AR)
                                </span>
                                <span className="text-xs font-extrabold text-emerald-300">
                                  {getMention(s.moyenne)} • Rang {formatRankFr(s.rang, s.isExAequo)}/{students.length}
                                </span>
                              </div>
                              <span className="text-xl font-black text-white shrink-0">
                                {s.moyenne}
                                <span className="text-xs font-normal text-slate-400">/{baseScale}</span>
                              </span>
                            </div>
                          )}
                        </>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => downloadPDF(s)}
                          disabled={isExportingPdf}
                          className="py-2.5 px-3 border border-slate-200 hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <FileText size={14} className={isFrancoArabic ? 'text-emerald-600' : 'text-blue-600'} />
                          <span>PDF HD</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => printBulletins([s])}
                          title="Imprimer ou Enregistrer en PDF vectoriel 100% net"
                          className="py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Printer size={14} />
                          <span>Imprimer</span>
                        </button>
                      </div>

                      {/* Templates PDF Haute Définition : Classique Portrait OU Franco-Arabe (Paysage / Portrait dédié) */}
                      <div style={{ position: 'absolute', top: '-10000px', left: 0 }}>
                        {isFrancoArabic ? (
                          <FrancoArabicBulletinPdf
                            student={s}
                            school={school}
                            logoSrc={effectiveLogoSrc}
                            classNameLabel={classes.find(c => c.id === selectedClassId)?.name || ''}
                            period={period}
                            year={year}
                            isSecondCycle={isSecondCycle}
                            baseScale={baseScale}
                            totalStudents={students.length}
                            isCombined={francoArabicCombined}
                            orientation={francoArabicOrientation}
                            classStats={classStats}
                            getMention={getMention}
                            getAppreciation={getAppreciation}
                          />
                        ) : (
                          <ClassicBulletinPdf
                            student={s}
                            school={school}
                            logoSrc={effectiveLogoSrc}
                            classNameLabel={classes.find(c => c.id === selectedClassId)?.name || ''}
                            period={period}
                            year={year}
                            isSecondCycle={isSecondCycle}
                            baseScale={baseScale}
                            totalStudents={students.length}
                            classStats={classStats}
                            getMention={getMention}
                            getAppreciation={getAppreciation}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* ONGLET 3 : CONFIGURATION DES MATIÈRES                    */}
        {/* ======================================================== */}
        {tab === 'config' && selectedClassId && (
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/80 space-y-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 uppercase">
                  {isFrancoArabic ? 'Matières de la classe (Sections Français & Arabe)' : 'Matières de la classe'}
                </h2>
                <p className="text-xs text-slate-500 font-medium">
                  {isFrancoArabic
                    ? 'Classez chaque matière dans la section Français (FR) ou Arabe (AR) pour les bulletins côte à côte'
                    : 'Définissez, modifiez ou réorganisez les disciplines et leurs coefficients'}
                </p>
              </div>

              {!isReadOnly && subjects.length > 1 && (
                <button
                  type="button"
                  onClick={() => setIsReorderMode(!isReorderMode)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition self-start sm:self-auto ${isReorderMode
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                >
                  <ArrowUpDown size={14} />
                  <span>{isReorderMode ? 'Terminer le tri' : 'Changer la place'}</span>
                </button>
              )}
            </div>

            {isFrancoArabic && dbMissingLanguageCol && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200/80 flex items-start gap-2.5 text-amber-900">
                <Database size={16} className="text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-extrabold">Classification FR/AR enregistrée localement sur cet appareil</p>
                  <p className="font-medium text-amber-800 mt-0.5">
                    Pour synchroniser la langue des matières entre tous les appareils dans Supabase, exécutez le script SQL <code className="bg-amber-100 px-1.5 py-0.5 rounded font-bold">migrations/add_franco_arabic_bulletins.sql</code> dans l'éditeur SQL de Supabase.
                  </p>
                </div>
              </div>
            )}

            {!isReadOnly && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pb-5 border-b border-slate-100 items-end">
                <div className={isFrancoArabic ? 'sm:col-span-5 space-y-1' : 'sm:col-span-6 space-y-1'}>
                  <label className="text-xs font-bold text-slate-700">Intitulé de la matière</label>
                  <input
                    value={newSubName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewSubName(val);
                      if (isFrancoArabic && val.trim().length >= 2) {
                        if (ARABIC_CHAR_REGEX.test(val) || ARABIC_KEYWORD_REGEX.test(val)) {
                          setNewSubLang('ar');
                        }
                      }
                    }}
                    type="text"
                    placeholder={isFrancoArabic ? 'Ex: Mathématiques, القرآن, الفقه, Arabe...' : 'Ex: Mathématiques, Histoire, Anglais...'}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-blue-600 transition"
                  />
                </div>

                {isFrancoArabic && (
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-bold text-slate-700">Section</label>
                    <select
                      value={newSubLang}
                      onChange={(e) => setNewSubLang(e.target.value as SubjectLanguage)}
                      className={`w-full px-3 py-2.5 border rounded-xl font-bold text-xs outline-none transition cursor-pointer ${newSubLang === 'ar'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 focus:border-emerald-600'
                          : 'bg-blue-50 border-blue-200 text-blue-800 focus:border-blue-600'
                        }`}
                    >
                      <option value="fr">Français (FR)</option>
                      <option value="ar">Arabe (AR)</option>
                    </select>
                  </div>
                )}

                <div className={isFrancoArabic ? 'sm:col-span-2 space-y-1' : 'sm:col-span-3 space-y-1'}>
                  <label className="text-xs font-bold text-slate-700">Coefficient</label>
                  <input
                    value={newSubCoeff}
                    onChange={(e) => setNewSubCoeff(e.target.value)}
                    type="number"
                    step="1"
                    placeholder="1"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-blue-600 transition"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    onClick={addSubject}
                    className={`w-full text-white font-bold text-xs py-2.5 rounded-xl transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer ${isFrancoArabic && newSubLang === 'ar'
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-blue-600 hover:bg-blue-700'
                      }`}
                  >
                    <Plus size={15} />
                    <span>Ajouter la matière</span>
                  </button>
                </div>
              </div>
            )}

            {activeModeSubjects.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-xs font-medium text-slate-400">Aucune matière configurée pour le moment.</p>
                {!isFrancoArabic && arabicSubjects.length > 0 && (
                  <p className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/80 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl">
                    <span>
                      {arabicSubjects.length} matière{arabicSubjects.length > 1 ? 's' : ''} arabe{arabicSubjects.length > 1 ? 's' : ''} masquée{arabicSubjects.length > 1 ? 's' : ''} en mode Classique.
                    </span>
                    <button
                      type="button"
                      onClick={() => persistBulletinOptions('franco_arabic', francoArabicCombined)}
                      className="underline font-black cursor-pointer"
                    >
                      Voir en Franco-Arabe
                    </button>
                  </p>
                )}
              </div>
            ) : !isFrancoArabic ? (
              <div className="space-y-2">
                {arabicSubjects.length > 0 && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-600">
                      <strong className="text-emerald-700">{arabicSubjects.length} matière{arabicSubjects.length > 1 ? 's' : ''} arabe{arabicSubjects.length > 1 ? 's' : ''}</strong> enregistrée{arabicSubjects.length > 1 ? 's' : ''} {arabicSubjects.length > 1 ? 'sont' : 'est'} exclue{arabicSubjects.length > 1 ? 's' : ''} du bulletin Classique.
                    </span>
                    <button
                      type="button"
                      onClick={() => persistBulletinOptions('franco_arabic', francoArabicCombined)}
                      className="text-emerald-700 hover:text-emerald-800 font-black uppercase text-[10px] tracking-wider self-start sm:self-auto cursor-pointer"
                    >
                      Passer en Franco-Arabe →
                    </button>
                  </div>
                )}

                {frenchSubjects.map((s, idx) => {
                  const globalIdx = subjects.findIndex((item) => String(item.id) === String(s.id));
                  const isEditing = editingSubjectId === String(s.id);
                  const coeff = Number(s.coefficient) || 1;

                  return (
                    <div
                      key={s.id}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border transition ${isEditing
                          ? 'bg-blue-50/40 border-blue-300'
                          : 'bg-slate-50/70 border-slate-200/80 hover:bg-slate-50'
                        }`}
                    >
                      {isEditing ? (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
                          <input
                            type="text"
                            value={editSubName}
                            onChange={(e) => setEditSubName(e.target.value)}
                            className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg font-bold text-xs text-slate-900 outline-none focus:border-blue-600"
                            placeholder="Nom de la matière"
                            autoFocus
                          />
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-600 shrink-0">Coeff :</span>
                            <input
                              type="number"
                              step="1"
                              min="1"
                              value={editSubCoeff}
                              onChange={(e) => setEditSubCoeff(e.target.value)}
                              className="w-20 px-3 py-2 bg-white border border-slate-300 rounded-lg font-bold text-xs text-slate-900 outline-none focus:border-blue-600 text-center"
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => saveEditSubject(s)}
                              className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition"
                              title="Enregistrer"
                            >
                              <Check size={14} />
                              <span>Valider</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSubjectId(null)}
                              className="p-2 border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 rounded-lg transition"
                              title="Annuler"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-3">
                            {isReorderMode && !isReadOnly && (
                              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-1 shadow-2xs">
                                <button
                                  type="button"
                                  onClick={() => moveSubject(globalIdx, 'up', 'fr')}
                                  disabled={idx === 0}
                                  className="p-1 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded disabled:opacity-30 transition"
                                  title="Monter"
                                >
                                  <ArrowUp size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveSubject(globalIdx, 'down', 'fr')}
                                  disabled={idx === frenchSubjects.length - 1}
                                  className="p-1 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded disabled:opacity-30 transition"
                                  title="Descendre"
                                >
                                  <ArrowDown size={14} />
                                </button>
                              </div>
                            )}

                            <div>
                              <p className="font-bold text-slate-900 text-sm">{s.subject_name}</p>
                              <span className="text-xs font-bold text-blue-600">
                                Coefficient : {coeff} • Barème : /{baseScale * coeff}
                              </span>
                            </div>
                          </div>

                          {!isReadOnly && (
                            <div className="flex items-center gap-1.5 self-end sm:self-auto">
                              <button
                                type="button"
                                onClick={() => startEditSubject(s)}
                                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                                title="Modifier la matière ou le coefficient"
                              >
                                <Edit3 size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteSubject(s.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                                title="Supprimer la matière"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              /* MODE FRANCO-ARABE : DEUX SECTIONS SÉPARÉES (FRANÇAIS À GAUCHE, ARABE À DROITE) */
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {[
                  {
                    lang: 'fr' as SubjectLanguage,
                    title: 'Section Française (FR)',
                    subtitle: 'Affichée sur le bulletin de gauche',
                    items: frenchSubjects,
                    accentBorder: 'border-blue-200/80',
                    accentHeader: 'bg-blue-50/70 text-blue-800 border-blue-100',
                    badgeClass: 'text-blue-600',
                    switchLabel: 'Passer en AR',
                    switchTarget: 'ar' as SubjectLanguage,
                  },
                  {
                    lang: 'ar' as SubjectLanguage,
                    title: 'Section Arabe (AR)',
                    subtitle: 'Affichée sur le bulletin de droite (كشف النقاط العربي)',
                    items: arabicSubjects,
                    accentBorder: 'border-emerald-200/80',
                    accentHeader: 'bg-emerald-50/70 text-emerald-800 border-emerald-100',
                    badgeClass: 'text-emerald-600',
                    switchLabel: 'Passer en FR',
                    switchTarget: 'fr' as SubjectLanguage,
                  },
                ].map((section) => (
                  <div key={section.lang} className={`rounded-2xl border ${section.accentBorder} overflow-hidden flex flex-col`}>
                    <div className={`px-4 py-3 border-b ${section.accentHeader} flex items-center justify-between`}>
                      <div>
                        <h3 className="text-xs font-black uppercase tracking-wider">{section.title}</h3>
                        <p className="text-[11px] font-medium opacity-80">{section.subtitle}</p>
                      </div>
                      <span className="text-xs font-black bg-white/90 px-2.5 py-1 rounded-lg">
                        {section.items.length}
                      </span>
                    </div>

                    <div className="p-3 space-y-2 flex-1 bg-white">
                      {section.items.length === 0 ? (
                        <p className="text-xs font-medium text-slate-400 py-8 text-center">
                          Aucune matière dans cette section.
                        </p>
                      ) : (
                        section.items.map((s, sectionIdx) => {
                          const globalIdx = subjects.findIndex((item) => String(item.id) === String(s.id));
                          const isEditing = editingSubjectId === String(s.id);
                          const coeff = Number(s.coefficient) || 1;

                          return (
                            <div
                              key={s.id}
                              className={`flex flex-col gap-2.5 p-3 rounded-xl border transition ${isEditing
                                  ? 'bg-blue-50/40 border-blue-300'
                                  : 'bg-slate-50/70 border-slate-200/80 hover:bg-slate-50'
                                }`}
                            >
                              {isEditing ? (
                                <div className="space-y-2">
                                  <input
                                    type="text"
                                    value={editSubName}
                                    onChange={(e) => setEditSubName(e.target.value)}
                                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-bold text-xs text-slate-900 outline-none focus:border-blue-600"
                                    placeholder="Nom de la matière"
                                    autoFocus
                                  />
                                  <div className="flex flex-wrap items-center gap-2">
                                    <select
                                      value={editSubLang}
                                      onChange={(e) => setEditSubLang(e.target.value as SubjectLanguage)}
                                      className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold text-xs text-slate-900 outline-none focus:border-blue-600"
                                    >
                                      <option value="fr">Français (FR)</option>
                                      <option value="ar">Arabe (AR)</option>
                                    </select>
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-xs font-bold text-slate-600">Coeff :</span>
                                      <input
                                        type="number"
                                        step="1"
                                        min="1"
                                        value={editSubCoeff}
                                        onChange={(e) => setEditSubCoeff(e.target.value)}
                                        className="w-16 px-2 py-1.5 bg-white border border-slate-300 rounded-lg font-bold text-xs text-slate-900 outline-none focus:border-blue-600 text-center"
                                      />
                                    </div>
                                    <div className="flex items-center gap-1.5 ml-auto">
                                      <button
                                        type="button"
                                        onClick={() => saveEditSubject(s)}
                                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition"
                                      >
                                        <Check size={14} />
                                        <span>Valider</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingSubjectId(null)}
                                        className="p-1.5 border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 rounded-lg transition"
                                      >
                                        <X size={14} />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {isReorderMode && !isReadOnly && (
                                      <div className="flex items-center gap-0.5 bg-white border border-slate-200 rounded-lg p-0.5 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => moveSubject(globalIdx, 'up', section.lang)}
                                          disabled={sectionIdx === 0}
                                          className="p-1 text-slate-600 hover:text-blue-600 rounded disabled:opacity-30 transition"
                                          title="Monter"
                                        >
                                          <ArrowUp size={13} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => moveSubject(globalIdx, 'down', section.lang)}
                                          disabled={sectionIdx === section.items.length - 1}
                                          className="p-1 text-slate-600 hover:text-blue-600 rounded disabled:opacity-30 transition"
                                          title="Descendre"
                                        >
                                          <ArrowDown size={13} />
                                        </button>
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <p className="font-bold text-slate-900 text-sm truncate">{s.subject_name}</p>
                                      <span className={`text-[11px] font-bold ${section.badgeClass}`}>
                                        Coeff. {coeff} • Barème /{baseScale * coeff}
                                      </span>
                                    </div>
                                  </div>

                                  {!isReadOnly && (
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => toggleSubjectLanguage(s, section.switchTarget)}
                                        className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase border transition cursor-pointer ${section.lang === 'fr'
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                            : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                                          }`}
                                        title={`Déplacer vers la section ${section.switchTarget.toUpperCase()}`}
                                      >
                                        {section.switchLabel}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => startEditSubject(s)}
                                        className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                                        title="Modifier"
                                      >
                                        <Edit3 size={14} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => deleteSubject(s.id)}
                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                                        title="Supprimer"
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </main>

      {/* MODALE DISCRÈTE : MODIFIER LES INFOS DE L'ÉCOLE SUR LES BULLETINS */}
      {showSchoolModal && (
        <div
          className="fixed inset-0 z-[120] bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !savingSchoolInfo && setShowSchoolModal(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Building2 size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-black text-slate-900 uppercase tracking-tight">
                    En-tête École sur les Bulletins
                  </h2>
                  <p className="text-[11px] font-medium text-slate-500">
                    Modifiez le nom, l&apos;académie, le CAP, l&apos;adresse et le téléphone affichés
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !savingSchoolInfo && setShowSchoolModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveSchoolInfo} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Aperçu rapide en direct de l'en-tête */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-center space-y-1">
                {[schoolForm.academie, schoolForm.rive, schoolForm.cap]
                  .map((v) => v.trim())
                  .filter(Boolean)
                  .filter((v, idx, arr) => arr.findIndex((i) => i.toLowerCase() === v.toLowerCase()) === idx)
                  .length > 0 && (
                  <p className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
                    {[schoolForm.academie, schoolForm.rive, schoolForm.cap]
                      .map((v) => v.trim())
                      .filter(Boolean)
                      .filter((v, idx, arr) => arr.findIndex((i) => i.toLowerCase() === v.toLowerCase()) === idx)
                      .join(' • ')}
                  </p>
                )}
                <p className="text-sm font-black text-slate-900 uppercase tracking-wide">
                  {schoolForm.name.trim() || 'Nom de votre établissement'}
                </p>
                <p className="text-[10px] font-semibold text-slate-600">
                  {[
                    schoolForm.address.trim(),
                    schoolForm.city.trim() ? `(${schoolForm.city.trim()})` : '',
                    schoolForm.phone.trim() ? `Tél. : ${schoolForm.phone.trim()}` : '',
                  ]
                    .filter(Boolean)
                    .join(' — ') || 'Adresse (Ville) — Tél. : ...'}
                </p>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Nom de l&apos;école sur le bulletin
                  </label>
                  <input
                    type="text"
                    required
                    value={schoolForm.name}
                    onChange={(e) => setSchoolForm((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="Ex: ÉCOLE PRIVÉE BILINGUE AL AMIN"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-600 transition"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Académie
                    </label>
                    <input
                      type="text"
                      value={schoolForm.academie}
                      onChange={(e) => setSchoolForm((prev) => ({ ...prev, academie: e.target.value }))}
                      placeholder="Ex: Académie Rive Droite"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-600 transition"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      CAP
                    </label>
                    <input
                      type="text"
                      value={schoolForm.cap}
                      onChange={(e) => setSchoolForm((prev) => ({ ...prev, cap: e.target.value }))}
                      placeholder="Ex: CAP de Banankabougou"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-600 transition"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Rive / Zone (optionnel)
                    </label>
                    <input
                      type="text"
                      value={schoolForm.rive}
                      onChange={(e) => setSchoolForm((prev) => ({ ...prev, rive: e.target.value }))}
                      placeholder="Ex: Rive Droite"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-600 transition"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Téléphone(s)
                    </label>
                    <input
                      type="text"
                      value={schoolForm.phone}
                      onChange={(e) => setSchoolForm((prev) => ({ ...prev, phone: e.target.value }))}
                      placeholder="Ex: +223 78 78 45 27 / 98 43 30 26"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-600 transition"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Adresse / Quartier
                    </label>
                    <input
                      type="text"
                      value={schoolForm.address}
                      onChange={(e) => setSchoolForm((prev) => ({ ...prev, address: e.target.value }))}
                      placeholder="Ex: Banankabougou"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-600 transition"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Ville
                    </label>
                    <input
                      type="text"
                      value={schoolForm.city}
                      onChange={(e) => setSchoolForm((prev) => ({ ...prev, city: e.target.value }))}
                      placeholder="Ex: Bamako"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-600 transition"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => logoFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  <Upload size={13} />
                  <span>{effectiveLogoSrc ? 'Changer le logo' : 'Ajouter un logo'}</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSchoolModal(false)}
                    disabled={savingSchoolInfo}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold transition cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={savingSchoolInfo}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {savingSchoolInfo ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>Enregistrer</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}