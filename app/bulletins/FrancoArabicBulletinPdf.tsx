'use client';

import React from 'react';
import {
  ARABIC_FONT_STACK,
  BulletinOrientation,
  BulletinStudentData,
  ClassBulletinStats,
  LATIN_FONT_STACK,
  formatRankFr,
  formatScoreFR,
  getShortAppreciation,
  getStudentCode,
} from './bulletinTypes';

export {
  type SubjectLanguage,
  type BulletinNoteItem,
  type BulletinStudentData,
  type BulletinOrientation,
  type ClassBulletinStats,
  getArabicMention,
  getArabicAppreciation,
  translatePeriodToArabic,
  formatRankFr,
  formatRankAr,
  formatScoreFR,
} from './bulletinTypes';

interface FrancoArabicBulletinPdfProps {
  student: BulletinStudentData;
  school: any;
  logoSrc: string | null;
  classNameLabel: string;
  period: string;
  year: string;
  isSecondCycle: boolean;
  baseScale: number;
  totalStudents: number;
  isCombined: boolean;
  orientation: BulletinOrientation;
  classStats: ClassBulletinStats;
  getMention: (m: number) => string;
  getAppreciation: (note: number | null, isExempt?: boolean) => string;
}

const HAS_ARABIC_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

function SchoolLogoMedallion({
  logoSrc,
  schoolName,
  size = 64,
}: {
  logoSrc: string | null;
  schoolName?: string;
  size?: number;
}) {
  const initial = (schoolName || 'E').trim().charAt(0).toUpperCase();
  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '14px',
        border: '1.5px solid #1e293b',
        padding: '2.5px',
        background: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: '10px',
          border: '1px solid #cbd5e1',
          background: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          padding: logoSrc ? '3px' : '0px',
        }}
      >
        {logoSrc ? (
          <img
            src={logoSrc}
            alt="Logo École"
            crossOrigin="anonymous"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              display: 'block',
            }}
          />
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              background: '#f1f5f9',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#0f172a',
            }}
          >
            <span style={{ fontSize: `${Math.round(size * 0.38)}px`, fontWeight: 900, lineHeight: 1 }}>
              {initial}
            </span>
            <span style={{ fontSize: '6.5px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', color: '#475569', marginTop: '2px' }}>
              ÉCOLE
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function MentionStamp({
  label,
  mention,
  isPassing,
  hasGrades,
  compact = false,
}: {
  label: string;
  mention: string;
  isPassing: boolean;
  hasGrades: boolean;
  compact?: boolean;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
      <span
        style={{
          fontSize: compact ? '7.2px' : '7.8px',
          fontWeight: 800,
          color: '#475569',
          textTransform: 'uppercase',
          letterSpacing: '0.9px',
        }}
      >
        {label}
      </span>
      <div
        style={{
          border: hasGrades
            ? isPassing
              ? '1.6px solid #15803d'
              : '1.6px dashed #be123c'
            : '1px solid #cbd5e1',
          borderRadius: '7px',
          padding: compact ? '3px 7px' : '4px 9px',
          background: hasGrades ? (isPassing ? '#dcfce7' : '#ffe4e6') : '#f8fafc',
          textAlign: 'center',
          minWidth: compact ? '56px' : '68px',
        }}
      >
        <span
          style={{
            display: 'block',
            fontSize: compact ? '8.5px' : '9.2px',
            fontWeight: 900,
            color: hasGrades ? (isPassing ? '#14532d' : '#9f1239') : '#94a3b8',
            textTransform: 'uppercase',
            letterSpacing: '0.4px',
            lineHeight: 1.15,
          }}
        >
          {hasGrades ? mention : '—'}
        </span>
      </div>
    </div>
  );
}

export default function FrancoArabicBulletinPdf(props: FrancoArabicBulletinPdfProps) {
  const {
    student: s,
    school,
    logoSrc,
    classNameLabel,
    period,
    year,
    isSecondCycle,
    baseScale,
    totalStudents,
    isCombined,
    orientation,
    classStats,
    getMention,
  } = props;

  const isLandscape = orientation === 'landscape';
  const passThreshold = isSecondCycle ? 10 : 5;
  const studentCode = getStudentCode(s);
  const todayLabel = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const rawRowCount = Math.max(s.notesFr.length, s.notesAr.length);
  const rowCount = Math.max(rawRowCount, isLandscape ? 7 : 10);

  const isDense = isLandscape ? rowCount > 9 : rowCount > 13;
  const isVeryDense = isLandscape ? rowCount > 12 : rowCount > 17;

  const cellPad = isVeryDense
    ? '3px 6px'
    : isDense
      ? '4.2px 7px'
      : isLandscape
        ? '5px 8px'
        : '6px 9px';
  const cellFont = isVeryDense
    ? '9.3px'
    : isDense
      ? '10px'
      : isLandscape
        ? '10.4px'
        : '11px';
  const thFont = isLandscape ? '9.8px' : '10.2px';

  const showCoeffCol = isLandscape && isSecondCycle;
  const sideCols = isSecondCycle ? (showCoeffCol ? 6 : 5) : 3;
  const summaryLabelSpan = isSecondCycle ? (showCoeffCol ? 3 : 2) : 1;
  const summaryValueSpan = isSecondCycle ? 2 : 1;

  const formattedCity = school?.city
    ? String(school.city).trim().charAt(0).toUpperCase() + String(school.city).trim().slice(1)
    : '';

  const subtitleParts = [
    school?.address,
    formattedCity ? `(${formattedCity})` : '',
    school?.phone ? `Tél. : ${school.phone}` : '',
  ].filter(Boolean);

  const metaParts = [school?.academie, school?.rive, school?.cap]
    .map((v) => (v ? String(v).trim() : ''))
    .filter(Boolean)
    .filter((v, idx, arr) => arr.findIndex((item) => item.toLowerCase() === v.toLowerCase()) === idx);

  const renderSubjectLabel = (name: string, coeff: number) => {
    const isArabicText = HAS_ARABIC_REGEX.test(name);
    const showInlineCoeff = !showCoeffCol && coeff > 1;
    return (
      <span
        dir={isArabicText ? 'rtl' : 'ltr'}
        style={{
          fontFamily: isArabicText ? ARABIC_FONT_STACK : LATIN_FONT_STACK,
          letterSpacing: isArabicText ? '0px' : undefined,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
        }}
      >
        <span>{name}</span>
        {showInlineCoeff && (
          <span
            dir="ltr"
            style={{
              fontFamily: LATIN_FONT_STACK,
              fontSize: '8.2px',
              fontWeight: 700,
              color: '#475569',
            }}
          >
            (×{coeff})
          </span>
        )}
      </span>
    );
  };

  return (
    <div
      id={`bulletin-pdf-${s.id}`}
      style={{
        width: isLandscape ? '297mm' : '210mm',
        minHeight: isLandscape ? '210mm' : '297mm',
        padding: isLandscape ? '6.5mm 8mm' : '8.5mm 9.5mm',
        background: '#ffffff',
        color: '#0f172a',
        fontFamily: LATIN_FONT_STACK,
        fontVariantNumeric: 'tabular-nums',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        pageBreakAfter: 'always',
        breakAfter: 'page',
        pageBreakInside: 'avoid',
      }}
    >
      {/* CADRE EXTÉRIEUR DOUBLE FILET (AJUSTÉ AU CONTENU POUR ÉVITER LE VIDE) */}
      <div
        style={{
          border: '1.5px solid #1e293b',
          borderRadius: '14px',
          padding: '3px',
          display: 'flex',
          flexDirection: 'column',
          background: '#ffffff',
        }}
      >
        <div
          style={{
            border: '0.8px solid #94a3b8',
            borderRadius: '11px',
            padding: isLandscape ? '10px 14px 9px 14px' : '13px 16px 11px 16px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-start',
          }}
        >
          <div>
            {/* ============================================================ */}
            {/* 1. EN-TÊTE ÉDITORIAL SOBRE & PRESTIGIEUX                     */}
            {/* ============================================================ */}
            <div style={{ textAlign: 'center', marginBottom: isLandscape ? '7px' : '11px' }}>
              {/* Micro sur-titre institutionnel */}
              {metaParts.length > 0 && (
                <p
                  style={{
                    margin: '0 0 4px 0',
                    fontSize: '8.2px',
                    fontWeight: 700,
                    color: '#475569',
                    textTransform: 'uppercase',
                    letterSpacing: '1.4px',
                  }}
                >
                  {metaParts.join('  •  ')}
                </p>
              )}

              {/* Bandeau Nom de l'école (gris perle doux + filet fin) */}
              <div
                style={{
                  background: '#eef1f5',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: isLandscape ? '6px 16px' : '8px 18px',
                  marginBottom: '4px',
                }}
              >
                <h1
                  style={{
                    margin: 0,
                    fontSize: isLandscape ? '17.5px' : '20px',
                    fontWeight: 900,
                    color: '#0f172a',
                    letterSpacing: '1px',
                    textTransform: 'uppercase',
                    lineHeight: 1.15,
                  }}
                >
                  {school?.name || 'ÉCOLE PRIVÉE BILINGUE'}
                </h1>
              </div>

              {/* Coordonnées centrées */}
              {subtitleParts.length > 0 && (
                <p
                  style={{
                    margin: '0 0 6px 0',
                    fontSize: isLandscape ? '9.6px' : '10.3px',
                    fontWeight: 600,
                    color: '#334155',
                    letterSpacing: '0.2px',
                  }}
                >
                  {subtitleParts.join('  —  ')}
                </p>
              )}

              {/* Bandeau Année Scolaire */}
              <div
                style={{
                  background: '#f1f5f9',
                  borderRadius: '7px',
                  padding: isLandscape ? '3.5px 12px' : '4.5px 14px',
                  marginBottom: '5px',
                  borderTop: '0.8px solid #cbd5e1',
                  borderBottom: '0.8px solid #cbd5e1',
                }}
              >
                <p
                  style={{
                    margin: 0,
                    fontSize: isLandscape ? '10.8px' : '11.8px',
                    fontWeight: 800,
                    color: '#0f172a',
                    letterSpacing: '0.6px',
                  }}
                >
                  Année Scolaire {year}
                </p>
              </div>

              {/* Titre du bulletin + petit filet d'accent centré */}
              <h2
                style={{
                  margin: 0,
                  fontSize: isLandscape ? '14px' : '15.8px',
                  fontWeight: 900,
                  color: '#0f172a',
                  letterSpacing: '0.1px',
                }}
              >
                Bulletin de notes — {period}
              </h2>
              <div
                style={{
                  width: '72px',
                  height: '2px',
                  background: '#0f172a',
                  borderRadius: '999px',
                  margin: '4px auto 0 auto',
                }}
              />
            </div>

            {/* ============================================================ */}
            {/* 2. CARTOUCHE IDENTITÉ ÉLÈVE + MÉDAILLON LOGO CENTRÉ          */}
            {/* ============================================================ */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                marginBottom: isLandscape ? '8px' : '11px',
                padding: isLandscape ? '7px 12px' : '9px 14px',
                background: '#fafbfc',
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
              }}
            >
              {/* Gauche : ID Élève + Prénoms & NOMS */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: isLandscape ? '4px' : '6px' }}>
                  <span style={{ fontSize: isLandscape ? '9.5px' : '10.2px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    ID_Élève :
                  </span>
                  <span
                    style={{
                      background: '#ffffff',
                      border: '1.4px solid #1e293b',
                      color: '#0f172a',
                      padding: '1.5px 9px',
                      borderRadius: '6px',
                      fontSize: isLandscape ? '10px' : '10.8px',
                      fontWeight: 900,
                      letterSpacing: '0.6px',
                    }}
                  >
                    {studentCode}
                  </span>
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: isLandscape ? '11px' : '12px',
                    fontWeight: 700,
                    color: '#334155',
                  }}
                >
                  Prénoms &amp; NOMS :{' '}
                  <span style={{ fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.2px' }}>
                    {s.first_name} {s.last_name}
                  </span>
                </p>
              </div>

              {/* Centre : Médaillon Logo de l'école (grand et bien visible) */}
              <div style={{ display: 'flex', justifyContent: 'center', flexShrink: 0, padding: '2px 6px' }}>
                <SchoolLogoMedallion
                  logoSrc={logoSrc}
                  schoolName={school?.name}
                  size={isLandscape ? 80 : 98}
                />
              </div>

              {/* Droite : Classe + Effectif + Barème */}
              <div style={{ flex: 1, textAlign: 'right', minWidth: 0 }}>
                <p
                  style={{
                    margin: 0,
                    fontSize: isLandscape ? '11.2px' : '12.2px',
                    fontWeight: 700,
                    color: '#334155',
                  }}
                >
                  Classe :{' '}
                  <span style={{ fontWeight: 900, color: '#0f172a' }}>{classNameLabel}</span>
                </p>
                <p
                  style={{
                    margin: '4px 0 0 0',
                    fontSize: isLandscape ? '9.2px' : '10px',
                    fontWeight: 600,
                    color: '#475569',
                  }}
                >
                  Effectif : <strong style={{ color: '#0f172a' }}>{totalStudents}</strong> élèves &nbsp;•&nbsp; Barème <strong style={{ color: '#0f172a' }}>/{baseScale}</strong>
                </p>
              </div>
            </div>

            {/* ============================================================ */}
            {/* 3. GRAND TABLEAU UNIFIÉ CÔTE À CÔTE (FRANÇAIS | ARABE)       */}
            {/* ============================================================ */}
            <div
              style={{
                border: '1.8px solid #0f172a',
                borderRadius: '11px',
                overflow: 'hidden',
                background: '#ffffff',
              }}
            >
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  tableLayout: 'fixed',
                }}
              >
                <thead>
                  <tr style={{ background: '#e9eef4', borderBottom: '1.8px solid #0f172a' }}>
                    {/* En-tête FRANÇAIS */}
                    <th
                      style={{
                        padding: isLandscape ? '6px 8px' : '7.5px 9px',
                        textAlign: 'center',
                        fontSize: thFont,
                        fontWeight: 900,
                        color: '#0f172a',
                        textTransform: 'uppercase',
                        letterSpacing: '0.8px',
                        borderRight: '1px solid #64748b',
                        width: isSecondCycle ? (showCoeffCol ? '19%' : '20%') : '26%',
                      }}
                    >
                      FRANÇAIS
                    </th>
                    {showCoeffCol && (
                      <th
                        style={{
                          padding: '6px 4px',
                          textAlign: 'center',
                          fontSize: '8.8px',
                          fontWeight: 900,
                          color: '#0f172a',
                          textTransform: 'uppercase',
                          borderRight: '1px solid #64748b',
                          width: '4%',
                        }}
                      >
                        CF
                      </th>
                    )}
                    {isSecondCycle && (
                      <>
                        <th
                          style={{
                            padding: '6px 4px',
                            textAlign: 'center',
                            fontSize: '8.8px',
                            fontWeight: 900,
                            color: '#0f172a',
                            textTransform: 'uppercase',
                            borderRight: '1px solid #64748b',
                            width: showCoeffCol ? '6%' : '6.5%',
                          }}
                        >
                          CL.
                        </th>
                        <th
                          style={{
                            padding: '6px 4px',
                            textAlign: 'center',
                            fontSize: '8.8px',
                            fontWeight: 900,
                            color: '#0f172a',
                            textTransform: 'uppercase',
                            borderRight: '1px solid #64748b',
                            width: showCoeffCol ? '6%' : '6.5%',
                          }}
                        >
                          CP.
                        </th>
                      </>
                    )}
                    <th
                      style={{
                        padding: isLandscape ? '6px 5px' : '7.5px 6px',
                        textAlign: 'center',
                        fontSize: isSecondCycle ? '9px' : thFont,
                        fontWeight: 900,
                        color: '#0f172a',
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                        borderRight: '1px solid #64748b',
                        width: isSecondCycle ? '7%' : '10%',
                      }}
                    >
                      {isSecondCycle ? 'MOY.' : 'NOTES'}
                    </th>
                    <th
                      style={{
                        padding: isLandscape ? '6px 6px' : '7.5px 6px',
                        textAlign: 'center',
                        fontSize: isSecondCycle ? '9px' : thFont,
                        fontWeight: 900,
                        color: '#0f172a',
                        textTransform: 'uppercase',
                        letterSpacing: '0.4px',
                        borderRight: '2.5px solid #0f172a',
                        width: isSecondCycle ? (showCoeffCol ? '8%' : '10%') : '14%',
                      }}
                    >
                      APPRÉCIAT°
                    </th>

                    {/* En-tête ARABE */}
                    <th
                      style={{
                        padding: isLandscape ? '6px 8px' : '7.5px 9px',
                        textAlign: 'center',
                        fontSize: thFont,
                        fontWeight: 900,
                        color: '#0f172a',
                        textTransform: 'uppercase',
                        letterSpacing: '0.8px',
                        borderRight: '1px solid #64748b',
                        width: isSecondCycle ? (showCoeffCol ? '19%' : '20%') : '26%',
                      }}
                    >
                      ARABE
                    </th>
                    {showCoeffCol && (
                      <th
                        style={{
                          padding: '6px 4px',
                          textAlign: 'center',
                          fontSize: '8.8px',
                          fontWeight: 900,
                          color: '#0f172a',
                          textTransform: 'uppercase',
                          borderRight: '1px solid #64748b',
                          width: '4%',
                        }}
                      >
                        CF
                      </th>
                    )}
                    {isSecondCycle && (
                      <>
                        <th
                          style={{
                            padding: '6px 4px',
                            textAlign: 'center',
                            fontSize: '8.8px',
                            fontWeight: 900,
                            color: '#0f172a',
                            textTransform: 'uppercase',
                            borderRight: '1px solid #64748b',
                            width: showCoeffCol ? '6%' : '6.5%',
                          }}
                        >
                          CL.
                        </th>
                        <th
                          style={{
                            padding: '6px 4px',
                            textAlign: 'center',
                            fontSize: '8.8px',
                            fontWeight: 900,
                            color: '#0f172a',
                            textTransform: 'uppercase',
                            borderRight: '1px solid #64748b',
                            width: showCoeffCol ? '6%' : '6.5%',
                          }}
                        >
                          CP.
                        </th>
                      </>
                    )}
                    <th
                      style={{
                        padding: isLandscape ? '6px 5px' : '7.5px 6px',
                        textAlign: 'center',
                        fontSize: isSecondCycle ? '9px' : thFont,
                        fontWeight: 900,
                        color: '#0f172a',
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                        borderRight: '1px solid #64748b',
                        width: isSecondCycle ? '7%' : '10%',
                      }}
                    >
                      {isSecondCycle ? 'MOY.' : 'NOTES'}
                    </th>
                    <th
                      style={{
                        padding: isLandscape ? '6px 6px' : '7.5px 6px',
                        textAlign: 'center',
                        fontSize: isSecondCycle ? '9px' : thFont,
                        fontWeight: 900,
                        color: '#0f172a',
                        textTransform: 'uppercase',
                        letterSpacing: '0.4px',
                        width: isSecondCycle ? (showCoeffCol ? '8%' : '10%') : '14%',
                      }}
                    >
                      APPRÉCIAT°
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {/* LIGNES DE MATIÈRES ALIGNÉES FACE À FACE */}
                  {Array.from({ length: rowCount }).map((_, idx) => {
                    const fr = s.notesFr[idx];
                    const ar = s.notesAr[idx];
                    const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';

                    return (
                      <tr key={idx} style={{ background: rowBg }}>
                        {/* CÔTÉ FRANÇAIS */}
                        <td
                          style={{
                            padding: cellPad,
                            borderBottom: '0.8px solid #94a3b8',
                            borderRight: '1px solid #64748b',
                            fontSize: cellFont,
                            fontWeight: 700,
                            color: '#0f172a',
                            lineHeight: 1.2,
                            wordBreak: 'break-word',
                          }}
                        >
                          {fr ? renderSubjectLabel(fr.name, fr.coeff) : '\u00A0'}
                        </td>

                        {showCoeffCol && (
                          <td
                            style={{
                              padding: cellPad,
                              borderBottom: '0.8px solid #94a3b8',
                              borderRight: '1px solid #64748b',
                              textAlign: 'center',
                              fontSize: cellFont,
                              fontWeight: 600,
                              color: '#475569',
                            }}
                          >
                            {fr ? (fr.isExempt ? '—' : fr.coeff) : ''}
                          </td>
                        )}

                        {isSecondCycle && (
                          <>
                            <td
                              style={{
                                padding: cellPad,
                                borderBottom: '0.8px solid #94a3b8',
                                borderRight: '1px solid #64748b',
                                textAlign: 'center',
                                fontSize: cellFont,
                                color: '#334155',
                              }}
                            >
                              {fr ? (fr.isExempt ? '—' : formatScoreFR(fr.noteClasse)) : ''}
                            </td>
                            <td
                              style={{
                                padding: cellPad,
                                borderBottom: '0.8px solid #94a3b8',
                                borderRight: '1px solid #64748b',
                                textAlign: 'center',
                                fontSize: cellFont,
                                color: '#334155',
                              }}
                            >
                              {fr ? (fr.isExempt ? '—' : formatScoreFR(fr.noteCompo)) : ''}
                            </td>
                          </>
                        )}

                        <td
                          style={{
                            padding: cellPad,
                            borderBottom: '0.8px solid #94a3b8',
                            borderRight: '1px solid #64748b',
                            textAlign: 'center',
                            fontSize: cellFont,
                            fontWeight: 800,
                            color: fr && !fr.isExempt && (fr.moyenneMatiere ?? 0) < passThreshold ? '#be123c' : '#0f172a',
                          }}
                        >
                          {fr ? (fr.isExempt ? '—' : formatScoreFR(fr.moyenneMatiere)) : ''}
                        </td>

                        <td
                          style={{
                            padding: cellPad,
                            borderBottom: '0.8px solid #94a3b8',
                            borderRight: '2.5px solid #0f172a',
                            textAlign: 'center',
                            fontSize: cellFont,
                            fontWeight: 600,
                            fontStyle: 'italic',
                            color: '#1e293b',
                          }}
                        >
                          {fr ? getShortAppreciation(fr.moyenneMatiere, baseScale, fr.isExempt) : ''}
                        </td>

                        {/* CÔTÉ ARABE */}
                        <td
                          style={{
                            padding: cellPad,
                            borderBottom: '0.8px solid #94a3b8',
                            borderRight: '1px solid #64748b',
                            fontSize: cellFont,
                            fontWeight: 700,
                            color: '#0f172a',
                            lineHeight: 1.2,
                            wordBreak: 'break-word',
                          }}
                        >
                          {ar ? renderSubjectLabel(ar.name, ar.coeff) : '\u00A0'}
                        </td>

                        {showCoeffCol && (
                          <td
                            style={{
                              padding: cellPad,
                              borderBottom: '0.8px solid #94a3b8',
                              borderRight: '1px solid #64748b',
                              textAlign: 'center',
                              fontSize: cellFont,
                              fontWeight: 600,
                              color: '#475569',
                            }}
                          >
                            {ar ? (ar.isExempt ? '—' : ar.coeff) : ''}
                          </td>
                        )}

                        {isSecondCycle && (
                          <>
                            <td
                              style={{
                                padding: cellPad,
                                borderBottom: '0.8px solid #94a3b8',
                                borderRight: '1px solid #64748b',
                                textAlign: 'center',
                                fontSize: cellFont,
                                color: '#334155',
                              }}
                            >
                              {ar ? (ar.isExempt ? '—' : formatScoreFR(ar.noteClasse)) : ''}
                            </td>
                            <td
                              style={{
                                padding: cellPad,
                                borderBottom: '0.8px solid #94a3b8',
                                borderRight: '1px solid #64748b',
                                textAlign: 'center',
                                fontSize: cellFont,
                                color: '#334155',
                              }}
                            >
                              {ar ? (ar.isExempt ? '—' : formatScoreFR(ar.noteCompo)) : ''}
                            </td>
                          </>
                        )}

                        <td
                          style={{
                            padding: cellPad,
                            borderBottom: '0.8px solid #94a3b8',
                            borderRight: '1px solid #64748b',
                            textAlign: 'center',
                            fontSize: cellFont,
                            fontWeight: 800,
                            color: ar && !ar.isExempt && (ar.moyenneMatiere ?? 0) < passThreshold ? '#be123c' : '#0f172a',
                          }}
                        >
                          {ar ? (ar.isExempt ? '—' : formatScoreFR(ar.moyenneMatiere)) : ''}
                        </td>

                        <td
                          style={{
                            padding: cellPad,
                            borderBottom: '0.8px solid #94a3b8',
                            textAlign: 'center',
                            fontSize: cellFont,
                            fontWeight: 600,
                            fontStyle: 'italic',
                            color: '#1e293b',
                          }}
                        >
                          {ar ? getShortAppreciation(ar.moyenneMatiere, baseScale, ar.isExempt) : ''}
                        </td>
                      </tr>
                    );
                  })}

                  {/* ============================================================ */}
                  {/* BLOC RÉCAPITULATIF INTÉGRÉ (DOUBLE FILET + HIÉRARCHIE N&B)   */}
                  {/* ============================================================ */}
                  {[
                    {
                      label: 'TOTAL :',
                      frVal: s.totalCoeffsFr > 0 ? formatScoreFR(s.totalPointsFr) : '—',
                      arVal: s.totalCoeffsAr > 0 ? formatScoreFR(s.totalPointsAr) : '—',
                      isPrimary: false,
                      bg: '#f8fafc',
                    },
                    {
                      label: 'Moyenne :',
                      frVal: s.totalCoeffsFr > 0 ? `${formatScoreFR(s.moyenneFr)}` : '—',
                      arVal: s.totalCoeffsAr > 0 ? `${formatScoreFR(s.moyenneAr)}` : '—',
                      isPrimary: true,
                      bg: '#eef1f5',
                    },
                    {
                      label: 'Rang :',
                      frVal: s.totalCoeffsFr > 0 ? formatRankFr(s.rangFr, s.isExAequoFr) : '—',
                      arVal: s.totalCoeffsAr > 0 ? formatRankFr(s.rangAr, s.isExAequoAr) : '—',
                      isPrimary: false,
                      bg: '#ffffff',
                    },
                    {
                      label: 'Plus forte Moy. :',
                      frVal: s.totalCoeffsFr > 0 ? formatScoreFR(classStats.fr.highest) : '—',
                      arVal: s.totalCoeffsAr > 0 ? formatScoreFR(classStats.ar.highest) : '—',
                      isPrimary: false,
                      bg: '#fafbfc',
                    },
                    {
                      label: 'Plus faible Moy. :',
                      frVal: s.totalCoeffsFr > 0 ? formatScoreFR(classStats.fr.lowest) : '—',
                      arVal: s.totalCoeffsAr > 0 ? formatScoreFR(classStats.ar.lowest) : '—',
                      isPrimary: false,
                      bg: '#ffffff',
                    },
                  ].map((row, rowIdx) => {
                    const isFirst = rowIdx === 0;
                    const isLast = rowIdx === 4;
                    const borderTop = isFirst ? '2px solid #0f172a' : undefined;
                    const borderBottom = isLast ? 'none' : '0.8px solid #94a3b8';

                    return (
                      <tr key={row.label} style={{ background: '#ffffff' }}>
                        {/* FR Label */}
                        <td
                          colSpan={summaryLabelSpan}
                          style={{
                            padding: row.isPrimary ? '6.5px 9px' : cellPad,
                            borderTop,
                            borderBottom,
                            borderRight: '1px solid #64748b',
                            fontSize: row.isPrimary ? '11.5px' : cellFont,
                            fontWeight: row.isPrimary ? 900 : 800,
                            color: row.isPrimary ? '#1e3a8a' : '#0f172a',
                            background: row.isPrimary ? '#dbeafe' : row.bg,
                          }}
                        >
                          {row.label}
                        </td>

                        {/* FR Value */}
                        <td
                          colSpan={summaryValueSpan}
                          style={{
                            padding: row.isPrimary ? '6.5px 6px' : cellPad,
                            borderTop,
                            borderBottom,
                            borderRight: '1px solid #64748b',
                            textAlign: 'center',
                            fontSize: row.isPrimary ? '14.5px' : cellFont,
                            fontWeight: 900,
                            background: row.isPrimary ? '#dbeafe' : row.bg,
                            color: row.isPrimary
                              ? s.totalCoeffsFr === 0
                                ? '#64748b'
                                : s.moyenneFr >= passThreshold
                                  ? '#1d4ed8'
                                  : '#be123c'
                              : '#0f172a',
                          }}
                        >
                          {row.frVal}
                        </td>

                        {/* FR Tampon Mention (rowSpan=5) */}
                        {isFirst && (
                          <td
                            rowSpan={5}
                            style={{
                              padding: '6px 4px',
                              borderTop,
                              borderRight: '2.5px solid #0f172a',
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              background: '#ffffff',
                            }}
                          >
                            <MentionStamp
                              label="Mention"
                              mention={getMention(s.moyenneFr)}
                              isPassing={s.moyenneFr >= passThreshold}
                              hasGrades={s.totalCoeffsFr > 0}
                              compact={isSecondCycle}
                            />
                          </td>
                        )}

                        {/* AR Label */}
                        <td
                          colSpan={summaryLabelSpan}
                          style={{
                            padding: row.isPrimary ? '6.5px 9px' : cellPad,
                            borderTop,
                            borderBottom,
                            borderRight: '1px solid #64748b',
                            fontSize: row.isPrimary ? '11.5px' : cellFont,
                            fontWeight: row.isPrimary ? 900 : 800,
                            color: row.isPrimary ? '#065f46' : '#0f172a',
                            background: row.isPrimary ? '#d1fae5' : row.bg,
                          }}
                        >
                          {row.label}
                        </td>

                        {/* AR Value */}
                        <td
                          colSpan={summaryValueSpan}
                          style={{
                            padding: row.isPrimary ? '6.5px 6px' : cellPad,
                            borderTop,
                            borderBottom,
                            borderRight: '1px solid #64748b',
                            textAlign: 'center',
                            fontSize: row.isPrimary ? '14.5px' : cellFont,
                            fontWeight: 900,
                            background: row.isPrimary ? '#d1fae5' : row.bg,
                            color: row.isPrimary
                              ? s.totalCoeffsAr === 0
                                ? '#64748b'
                                : s.moyenneAr >= passThreshold
                                  ? '#047857'
                                  : '#be123c'
                              : '#0f172a',
                          }}
                        >
                          {row.arVal}
                        </td>

                        {/* AR Tampon Mention (rowSpan=5) */}
                        {isFirst && (
                          <td
                            rowSpan={5}
                            style={{
                              padding: '6px 4px',
                              borderTop,
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              background: '#ffffff',
                            }}
                          >
                            <MentionStamp
                              label="Mention"
                              mention={getMention(s.moyenneAr)}
                              isPassing={s.moyenneAr >= passThreshold}
                              hasGrades={s.totalCoeffsAr > 0}
                              compact={isSecondCycle}
                            />
                          </td>
                        )}
                      </tr>
                    );
                  })}

                  {/* LIGNE OPTIONNELLE : RÉSULTAT GÉNÉRAL COMBINÉ (SI CALCULS RASSEMBLÉS) */}
                  {isCombined && (
                    <tr style={{ background: '#eff6ff', borderTop: '2px solid #1e3a8a' }}>
                      <td colSpan={sideCols * 2} style={{ padding: isLandscape ? '7px 12px' : '9px 14px' }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '10px',
                          }}
                        >
                          <span style={{ fontSize: '10.5px', fontWeight: 900, color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.6px' }}>
                            Résultat Général Combiné (FR + AR)
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11px', fontWeight: 700, color: '#0f172a' }}>
                            <span>Total : <strong>{formatScoreFR(s.totalPoints)}</strong></span>
                            <span
                              style={{
                                background: s.moyenne >= passThreshold ? '#1d4ed8' : '#be123c',
                                color: '#ffffff',
                                padding: '3px 10px',
                                borderRadius: '7px',
                                fontSize: '13.5px',
                                fontWeight: 900,
                              }}
                            >
                              Moyenne : {formatScoreFR(s.moyenne)}/{baseScale}
                            </span>
                            <span>Rang : <strong>{formatRankFr(s.rang, s.isExAequo)}/{totalStudents}</strong></span>
                            <span
                              style={{
                                border: `1.5px solid ${s.moyenne >= passThreshold ? '#15803d' : '#be123c'}`,
                                background: s.moyenne >= passThreshold ? '#dcfce7' : '#ffe4e6',
                                color: s.moyenne >= passThreshold ? '#14532d' : '#9f1239',
                                padding: '2.5px 9px',
                                borderRadius: '6px',
                                fontSize: '9.5px',
                                fontWeight: 900,
                                textTransform: 'uppercase',
                              }}
                            >
                              {getMention(s.moyenne)}
                            </span>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ============================================================ */}
          {/* 4. SÉPARATEUR ÉDITORIAL + CADRE 3 SIGNATURES + PIED DE PAGE  */}
          {/* ============================================================ */}
          <div style={{ marginTop: isLandscape ? '7px' : '12px' }}>
            {/* Ligne séparatrice stylée avec point central */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: isLandscape ? '7px' : '10px' }}>
              <div style={{ flex: 1, borderTop: '1.6px dashed #334155' }} />
              <div style={{ width: '6px', height: '6px', borderRadius: '999px', background: '#0f172a' }} />
              <div style={{ flex: 1, borderTop: '1.6px dashed #334155' }} />
            </div>

            {/* Cadre 3 Signatures avec en-têtes structurés */}
            <div
              style={{
                display: 'flex',
                border: '1.6px solid #0f172a',
                borderRadius: '10px',
                overflow: 'hidden',
                minHeight: isLandscape ? '56px' : '78px',
                background: '#ffffff',
              }}
            >
              {[
                { title: 'Maître (sse)', sub: 'Signature' },
                { title: 'Directeur', sub: 'Cachet & signature' },
                { title: 'Visa des Parents', sub: 'Vu et pris connaissance' },
              ].map((sig, i) => (
                <div
                  key={sig.title}
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    borderRight: i < 2 ? '1.2px solid #1e293b' : 'none',
                  }}
                >
                  <div
                    style={{
                      background: '#f1f5f9',
                      borderBottom: '0.8px solid #cbd5e1',
                      padding: isLandscape ? '4px 8px' : '5px 10px',
                      textAlign: 'center',
                    }}
                  >
                    <p style={{ margin: 0, fontSize: isLandscape ? '10px' : '10.8px', fontWeight: 900, color: '#0f172a', letterSpacing: '0.3px' }}>
                      {sig.title}
                    </p>
                  </div>
                  <div style={{ padding: '4px 8px', textAlign: 'center' }}>
                    <span style={{ fontSize: '7.5px', fontWeight: 600, color: '#64748b', fontStyle: 'italic' }}>
                      {sig.sub}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Micro pied de page officiel */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '6px',
                fontSize: '8px',
                fontWeight: 600,
                color: '#64748b',
              }}
            >
              <span>
                Fait {formattedCity ? `à ${formattedCity}, ` : ''}le {todayLabel}
              </span>
              <span style={{ textTransform: 'uppercase', letterSpacing: '0.6px' }}>
                {school?.name || 'Établissement Scolaire'} — Bulletin Officiel
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
