"use client";

import { useEffect, useState } from 'react';
import { Wifi, WifiOff, RefreshCw, X, ShieldAlert } from 'lucide-react';
import { OFFLINE_WRITE_BLOCKED_EVENT, OFFLINE_WRITE_MESSAGE } from '@/utils/supabase';

export default function ConnectionStatus() {
  const [isOnline, setIsOnline] = useState(true);
  const [showReconnectedToast, setShowReconnectedToast] = useState(false);
  const [blockedModalMessage, setBlockedModalMessage] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    setIsOnline(navigator.onLine);

    const handleOnline = () => {
      setIsOnline(true);
      setBlockedModalMessage(null);
      setShowReconnectedToast(true);
      setTimeout(() => setShowReconnectedToast(false), 3000);
    };

    const handleOffline = () => {
      setIsOnline(false);
      setShowReconnectedToast(false);
    };

    const handleWriteBlocked = (event: Event) => {
      const customEvent = event as CustomEvent<{ message?: string }>;
      setBlockedModalMessage(customEvent.detail?.message || OFFLINE_WRITE_MESSAGE);
      if (!navigator.onLine) {
        setIsOnline(false);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(OFFLINE_WRITE_BLOCKED_EVENT, handleWriteBlocked);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(OFFLINE_WRITE_BLOCKED_EVENT, handleWriteBlocked);
    };
  }, []);

  const handleCheckConnection = async () => {
    setIsChecking(true);
    try {
      const onlineNow = typeof navigator !== 'undefined' && navigator.onLine;
      setIsOnline(onlineNow);
      if (onlineNow) {
        setBlockedModalMessage(null);
        setShowReconnectedToast(true);
        setTimeout(() => setShowReconnectedToast(false), 2500);
      }
    } finally {
      setTimeout(() => setIsChecking(false), 350);
    }
  };

  return (
    <>
      {/* 1. PILULE DISCRÈTE HORS-LIGNE (EXPERIENCE NATIVE, NON BLOQUANTE) */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[110] flex items-center gap-2 px-3.5 py-2 rounded-full bg-slate-900/95 text-white shadow-lg border border-slate-700/80 backdrop-blur-md max-w-[92vw]"
        >
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
          <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="text-[11px] font-bold tracking-tight truncate">
            Hors-ligne • Consultation uniquement
          </span>
        </div>
      )}

      {/* 2. TOAST DISCRET DE RECONNEXION */}
      {isOnline && showReconnectedToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[110] flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-600 text-white shadow-lg"
        >
          <Wifi className="w-3.5 h-3.5 shrink-0" />
          <span className="text-[11px] font-bold">
            Connexion rétablie • Enregistrements activés
          </span>
        </div>
      )}

      {/* 3. ALERTE NATIVE LORS D'UNE TENTATIVE D'ENREGISTREMENT HORS-LIGNE */}
      {blockedModalMessage && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[150] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setBlockedModalMessage(null)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-3xl border border-slate-200 shadow-2xl p-6 space-y-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end -mb-3">
              <button
                type="button"
                onClick={() => setBlockedModalMessage(null)}
                aria-label="Fermer"
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-600">
              <ShieldAlert className="w-7 h-7" />
            </div>

            <div className="space-y-2">
              <h2 className="text-base font-black text-slate-900 tracking-tight">
                Connexion Internet requise
              </h2>
              <p className="text-xs font-medium text-slate-600 leading-relaxed">
                {blockedModalMessage}
              </p>
              <p className="text-[11px] font-semibold text-slate-400">
                Vous pouvez continuer à consulter toute l&apos;application hors-ligne sans risque de perte de données.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCheckConnection}
                disabled={isChecking}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
                <span>Vérifier</span>
              </button>
              <button
                type="button"
                onClick={() => setBlockedModalMessage(null)}
                className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition active:scale-[0.98] cursor-pointer"
              >
                Compris
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
