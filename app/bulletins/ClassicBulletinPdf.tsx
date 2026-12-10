'use client';

import React from 'react';
import {
  BulletinStudentData,
  ClassBulletinStats,
  LATIN_FONT_STACK,
  formatRankFr,
  formatScoreFR,
  getShortAppreciation,
  getStudentCode,
} from './bulletinTypes';

interface ClassicBulletinPdfProps {
  student: BulletinStudentData;
  school: any;
  logoSrc: string | null;
  classNameLabel: string;
  period: string;
  year: string;
  isSecondCycle: boolean;
  baseScale: number;
  totalStudents: number;
  classStats: ClassBulletinStats;
  getMention: (m: number) => string;
  getAppreciation: (note: number | null, isExempt?: boolean) => string;
}

export default function ClassicBulletinPdf({
  student: s,
  school,
  logoSrc,
  classNameLabel,
  period,
  year,
  isSecondCycle,
  baseScale,
  totalStudents,
  classStats,
  getMention,
  getAppreciation,
}: ClassicBulletinPdfProps) {
  const passThreshold = isSecondCycle ? 10 : 5;
  const studentCode = getStudentCode(s);
  const schoolInitial = (school?.name || 'E').trim().charAt(0).toUpperCase();
  const todayLabel = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const rowCount = Math.max(s.notes.length, 10);
  const isDense = rowCount > 13;
  const isVeryDense = rowCount > 17;
  const cellPad = isVeryDense ? '4px 8px' : isDense ? '5px 10px' : '7px 11px';
  const cellFont = isVeryDense ? '9.8px' : isDense ? '10.8px' : '11.5px';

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

  const summaryLabelSpan = isSecondCycle ? 4 : 2;
  const summaryValueSpan = 1;

  return (
    <div
      id={`bulletin-pdf-${s.id}`}
      style={{
        width: '210mm',
        minHeight: '297mm',
        padding: '8.5mm 9.5mm',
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
            padding: '13px 16px 11px 16px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-start',
          }}
        >
          <div>
            {/* 1. EN-TÊTE ÉDITORIAL SOBRE & PRESTIGIEUX */}
            <div style={{ textAlign: 'center', marginBottom: '11px' }}>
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

              <div
                style={{
                  background: '#eef1f5',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: '8px 18px',
                  marginBottom: '4px',
                }}
              >
                <h1
                  style={{
                    margin: 0,
                    fontSize: '20px',
                    fontWeight: 900,
                    color: '#0f172a',
                    letterSpacing: '1px',
                    textTransform: 'uppercase',
                    lineHeight: 1.15,
                  }}
                >
                  {school?.name || 'ÉTABLISSEMENT SCOLAIRE'}
                </h1>
              </div>

              {subtitleParts.length > 0 && (
                <p style={{ margin: '0 0 6px 0', fontSize: '10.3px', fontWeight: 600, color: '#334155', letterSpacing: '0.2px' }}>
                  {subtitleParts.join('  —  ')}
                </p>
              )}

              <div
                style={{
                  background: '#f1f5f9',
                  borderRadius: '7px',
                  padding: '4.5px 14px',
                  marginBottom: '5px',
                  borderTop: '0.8px solid #cbd5e1',
                  borderBottom: '0.8px solid #cbd5e1',
                }}
              >
                <p style={{ margin: 0, fontSize: '11.8px', fontWeight: 800, color: '#0f172a', letterSpacing: '0.6px' }}>
                  Année Scolaire {year}
                </p>
              </div>

              <h2 style={{ margin: 0, fontSize: '15.8px', fontWeight: 900, color: '#0f172a', letterSpacing: '0.1px' }}>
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

            {/* 2. CARTOUCHE IDENTITÉ ÉLÈVE + MÉDAILLON LOGO CENTRÉ */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                marginBottom: '11px',
                padding: '9px 14px',
                background: '#fafbfc',
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
              }}
            >
              {/* Gauche : ID + Prénoms & NOMS */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <span style={{ fontSize: '10.2px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    ID_Élève :
                  </span>
                  <span
                    style={{
                      background: '#ffffff',
                      border: '1.4px solid #1e293b',
                      color: '#0f172a',
                      padding: '1.5px 9px',
                      borderRadius: '6px',
                      fontSize: '10.8px',
                      fontWeight: 900,
                      letterSpacing: '0.6px',
                    }}
                  >
                    {studentCode}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                  Prénoms &amp; NOMS :{' '}
                  <span style={{ fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.2px' }}>
                    {s.first_name} {s.last_name}
                  </span>
                </p>
              </div>

              {/* Centre : Médaillon Logo double bordure (grand et bien visible) */}
              <div
                style={{
                  width: '98px',
                  height: '98px',
                  borderRadius: '16px',
                  border: '1.5px solid #1e293b',
                  padding: '3px',
                  background: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  margin: '2px 6px',
                }}
              >
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    borderRadius: '11px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    padding: logoSrc ? '4px' : '0px',
                  }}
                >
                  {logoSrc ? (
                    <img
                      src={logoSrc}
                      alt="Logo École"
                      crossOrigin="anonymous"
                      style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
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
                      <span style={{ fontSize: '34px', fontWeight: 900, lineHeight: 1 }}>{schoolInitial}</span>
                      <span style={{ fontSize: '8px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', color: '#475569', marginTop: '3px' }}>
                        ÉCOLE
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Droite : Classe + Effectif */}
              <div style={{ flex: 1, textAlign: 'right', minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: '12.2px', fontWeight: 700, color: '#334155' }}>
                  Classe : <span style={{ fontWeight: 900, color: '#0f172a' }}>{classNameLabel}</span>
                </p>
                <p style={{ margin: '4px 0 0 0', fontSize: '10px', fontWeight: 600, color: '#475569' }}>
                  Effectif : <strong style={{ color: '#0f172a' }}>{totalStudents}</strong> élèves &nbsp;•&nbsp; {isSecondCycle ? '2nd Cycle (/20)' : '1er Cycle (/10)'}
                </p>
              </div>
            </div>

            {/* 3. TABLEAU OFFICIEL ARRONDI + BLOC RÉCAPITULATIF INTÉGRÉ */}
            <div
              style={{
                border: '1.8px solid #0f172a',
                borderRadius: '11px',
                overflow: 'hidden',
                background: '#ffffff',
              }}
            >
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#e9eef4', borderBottom: '1.8px solid #0f172a' }}>
                    <th style={{ padding: '8px 11px', textAlign: 'left', fontSize: '10.2px', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.7px', borderRight: '1px solid #64748b' }}>
                      MATIÈRES
                    </th>
                    <th style={{ padding: '8px 6px', textAlign: 'center', fontSize: '9.8px', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', width: '54px', borderRight: '1px solid #64748b' }}>
                      COEFF
                    </th>
                    {isSecondCycle && (
                      <>
                        <th style={{ padding: '8px 6px', textAlign: 'center', fontSize: '9.8px', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', width: '64px', borderRight: '1px solid #64748b' }}>
                          CLASSE
                        </th>
                        <th style={{ padding: '8px 6px', textAlign: 'center', fontSize: '9.8px', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', width: '64px', borderRight: '1px solid #64748b' }}>
                          COMPO
                        </th>
                      </>
                    )}
                    <th style={{ padding: '8px 6px', textAlign: 'center', fontSize: '9.8px', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', width: '76px', borderRight: '1px solid #64748b' }}>
                      {isSecondCycle ? `MOY/${baseScale}` : 'NOTES'}
                    </th>
                    <th style={{ padding: '8px 6px', textAlign: 'center', fontSize: '9.8px', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', width: '76px', borderRight: '1px solid #64748b' }}>
                      PONDÉRÉ
                    </th>
                    <th style={{ padding: '8px 10px', textAlign: 'center', fontSize: '10.2px', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.5px', width: '142px' }}>
                      APPRÉCIAT°
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {Array.from({ length: rowCount }).map((_, idx) => {
                    const n = s.notes[idx];
                    const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';

                    return (
                      <tr key={idx} style={{ background: rowBg }}>
                        <td style={{ padding: cellPad, borderBottom: '0.8px solid #94a3b8', borderRight: '1px solid #64748b', fontSize: cellFont, fontWeight: 700, color: '#0f172a' }}>
                          {n ? n.name : '\u00A0'}
                        </td>
                        <td style={{ padding: cellPad, borderBottom: '0.8px solid #94a3b8', borderRight: '1px solid #64748b', textAlign: 'center', fontSize: cellFont, fontWeight: 600, color: '#475569' }}>
                          {n ? (n.isExempt ? '—' : n.coeff) : ''}
                        </td>
                        {isSecondCycle && (
                          <>
                            <td style={{ padding: cellPad, borderBottom: '0.8px solid #94a3b8', borderRight: '1px solid #64748b', textAlign: 'center', fontSize: cellFont, color: '#334155' }}>
                              {n ? (n.isExempt ? '—' : formatScoreFR(n.noteClasse)) : ''}
                            </td>
                            <td style={{ padding: cellPad, borderBottom: '0.8px solid #94a3b8', borderRight: '1px solid #64748b', textAlign: 'center', fontSize: cellFont, color: '#334155' }}>
                              {n ? (n.isExempt ? '—' : formatScoreFR(n.noteCompo)) : ''}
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
                            color: n && !n.isExempt && (n.moyenneMatiere ?? 0) < passThreshold ? '#be123c' : '#0f172a',
                          }}
                        >
                          {n ? (n.isExempt ? '—' : formatScoreFR(n.moyenneMatiere)) : ''}
                        </td>
                        <td style={{ padding: cellPad, borderBottom: '0.8px solid #94a3b8', borderRight: '1px solid #64748b', textAlign: 'center', fontSize: cellFont, fontWeight: 700, color: '#334155' }}>
                          {n ? (n.isExempt ? '—' : formatScoreFR(n.points)) : ''}
                        </td>
                        <td style={{ padding: cellPad, borderBottom: '0.8px solid #94a3b8', textAlign: 'center', fontSize: cellFont, fontWeight: 600, fontStyle: 'italic', color: '#1e293b' }}>
                          {n ? (isSecondCycle ? getAppreciation(n.moyenneMatiere, n.isExempt) : getShortAppreciation(n.moyenneMatiere, baseScale, n.isExempt)) : ''}
                        </td>
                      </tr>
                    );
                  })}

                  {/* 5 LIGNES RÉCAPITULATIVES INTÉGRÉES (DOUBLE FILET + HIÉRARCHIE N&B) */}
                  {[
                    { label: 'TOTAL :', val: formatScoreFR(s.totalPoints), isPrimary: false, bg: '#f8fafc' },
                    { label: 'Moyenne :', val: `${formatScoreFR(s.moyenne)} / ${baseScale}`, isPrimary: true, bg: '#eef1f5' },
                    { label: 'Rang :', val: `${formatRankFr(s.rang, s.isExAequo)} / ${totalStudents}`, isPrimary: false, bg: '#ffffff' },
                    { label: 'Plus forte Moy. :', val: formatScoreFR(classStats.global.highest), isPrimary: false, bg: '#fafbfc' },
                    { label: 'Plus faible Moy. :', val: formatScoreFR(classStats.global.lowest), isPrimary: false, bg: '#ffffff' },
                  ].map((row, rowIdx) => {
                    const isFirst = rowIdx === 0;
                    const isLast = rowIdx === 4;
                    const borderTop = isFirst ? '2px solid #0f172a' : undefined;
                    const borderBottom = isLast ? 'none' : '0.8px solid #94a3b8';

                    return (
                      <tr key={row.label} style={{ background: '#ffffff' }}>
                        <td
                          colSpan={summaryLabelSpan}
                          style={{
                            padding: row.isPrimary ? '7px 11px' : cellPad,
                            borderTop,
                            borderBottom,
                            borderRight: '1px solid #64748b',
                            fontSize: row.isPrimary ? '12px' : cellFont,
                            fontWeight: row.isPrimary ? 900 : 800,
                            color: row.isPrimary ? '#1e3a8a' : '#0f172a',
                            background: row.isPrimary ? '#dbeafe' : row.bg,
                          }}
                        >
                          {row.label}
                        </td>
                        <td
                          colSpan={summaryValueSpan + 1}
                          style={{
                            padding: row.isPrimary ? '7px 8px' : cellPad,
                            borderTop,
                            borderBottom,
                            borderRight: '1px solid #64748b',
                            textAlign: 'center',
                            fontSize: row.isPrimary ? '15px' : cellFont,
                            fontWeight: 900,
                            background: row.isPrimary ? '#dbeafe' : row.bg,
                            color: row.isPrimary
                              ? s.moyenne >= passThreshold
                                ? '#1d4ed8'
                                : '#be123c'
                              : '#0f172a',
                          }}
                        >
                          {row.val}
                        </td>
                        {isFirst && (
                          <td
                            rowSpan={5}
                            style={{
                              padding: '10px 8px',
                              borderTop,
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              background: '#ffffff',
                            }}
                          >
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                              <span style={{ fontSize: '8px', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '1px' }}>
                                Mention
                              </span>
                              <div
                                style={{
                                  border: s.moyenne >= passThreshold ? '1.8px solid #15803d' : '1.8px dashed #be123c',
                                  background: s.moyenne >= passThreshold ? '#dcfce7' : '#ffe4e6',
                                  padding: '5px 12px',
                                  borderRadius: '8px',
                                }}
                              >
                                <span
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 900,
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.5px',
                                    color: s.moyenne >= passThreshold ? '#14532d' : '#9f1239',
                                  }}
                                >
                                  {getMention(s.moyenne)}
                                </span>
                              </div>
                              <span style={{ fontSize: '9px', fontWeight: 700, color: '#475569', marginTop: '2px' }}>
                                Moy. Classe : <strong style={{ color: '#0f172a' }}>{formatScoreFR(classStats.global.avg)}</strong>
                              </span>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. SÉPARATEUR ÉDITORIAL + CADRE 3 SIGNATURES + PIED DE PAGE */}
          <div style={{ marginTop: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <div style={{ flex: 1, borderTop: '1.6px dashed #334155' }} />
              <div style={{ width: '6px', height: '6px', borderRadius: '999px', background: '#0f172a' }} />
              <div style={{ flex: 1, borderTop: '1.6px dashed #334155' }} />
            </div>

            <div
              style={{
                display: 'flex',
                border: '1.6px solid #0f172a',
                borderRadius: '10px',
                overflow: 'hidden',
                minHeight: '80px',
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
                      padding: '5px 10px',
                      textAlign: 'center',
                    }}
                  >
                    <p style={{ margin: 0, fontSize: '10.8px', fontWeight: 900, color: '#0f172a', letterSpacing: '0.3px' }}>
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
