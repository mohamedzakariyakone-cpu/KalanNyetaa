"use client";

import Link from 'next/link';
import { WifiOff, ArrowLeft, RefreshCw, Home } from 'lucide-react';

export default function OfflinePage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAFC] text-slate-900 p-6">
      <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-600">
          <WifiOff className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-black text-slate-900 tracking-tight">
            Page non disponible hors-ligne
          </h1>
          <p className="text-xs font-medium text-slate-500 leading-relaxed">
            Cette section n&apos;a pas encore été chargée sur cet appareil. Reconnectez-vous à Internet pour l&apos;ouvrir, ou revenez aux pages déjà consultées.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-4 py-3 text-xs font-bold text-slate-700 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Retour</span>
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-3 text-xs font-bold text-white transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Réessayer</span>
          </button>
        </div>

        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 pt-1"
        >
          <Home className="w-3.5 h-3.5" />
          <span>Aller au Tableau de bord</span>
        </Link>
      </div>
    </main>
  );
}
