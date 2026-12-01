import { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Play,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  FOOTBALL_HISTORY_MODULES,
  FOOTBALL_HISTORY_QUESTIONS,
} from '../data/footballHistory';

interface HistoryCenterViewProps {
  onStartFootballHistoryQuiz: () => void;
}

export function HistoryCenterView({
  onStartFootballHistoryQuiz,
}: HistoryCenterViewProps) {
  const [selectedId, setSelectedId] = useState<string>(
    FOOTBALL_HISTORY_MODULES[0].id
  );
  const [filterScope, setFilterScope] = useState<'all' | 'world' | 'indonesia'>(
    'all'
  );
  const [readIds, setReadIds] = useState<Set<string>>(
    () => new Set([FOOTBALL_HISTORY_MODULES[0].id])
  );

  const visibleModules = useMemo(() => {
    if (filterScope === 'indonesia') {
      return FOOTBALL_HISTORY_MODULES.filter((m) =>
        ['indonesia-early', 'pssi-1930', 'historical-figures'].includes(m.id)
      );
    }
    if (filterScope === 'world') {
      return FOOTBALL_HISTORY_MODULES.filter(
        (m) => !['indonesia-early', 'pssi-1930'].includes(m.id)
      );
    }
    return FOOTBALL_HISTORY_MODULES;
  }, [filterScope]);

  const activeModule =
    FOOTBALL_HISTORY_MODULES.find((m) => m.id === selectedId) ||
    visibleModules[0] ||
    FOOTBALL_HISTORY_MODULES[0];

  const handleSelectModule = (id: string) => {
    setSelectedId(id);
    setReadIds((prev) => new Set(prev).add(id));
  };

  const progressPct = Math.round(
    (readIds.size / FOOTBALL_HISTORY_MODULES.length) * 100
  );

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <section className="bg-gradient-to-br from-emerald-900 via-emerald-800 to-slate-900 rounded-2xl p-6 sm:p-8 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
            <Trophy className="w-4 h-4" />
            <span>Pusat Belajar Sejarah Sepak Bola</span>
            <span>·</span>
            <span>{FOOTBALL_HISTORY_QUESTIONS.length} Soal Terverifikasi</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            Dari Permainan Kuno Cuju & PSSI 1930 Hingga Era VAR Modern
          </h1>
          <p className="text-sm text-emerald-100 leading-relaxed">
            Pelajari 10 bab sejarah sepak bola dunia dan Indonesia secara terstruktur, lalu uji pemahaman Anda langsung di lapangan 2,5D QUICKPASS.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
          <div className="bg-slate-950/50 border border-white/15 rounded-xl px-4 py-2.5 text-left lg:text-right">
            <p className="text-[11px] font-bold uppercase text-emerald-300">
              Progres Bacaan
            </p>
            <p className="font-mono text-sm font-bold text-white">
              {readIds.size} / {FOOTBALL_HISTORY_MODULES.length} Modul ({progressPct}%)
            </p>
          </div>
          <button
            type="button"
            onClick={onStartFootballHistoryQuiz}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-extrabold shadow-lg cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Mainkan Kuis Sejarah Sepak Bola
          </button>
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
          {[
            { id: 'all' as const, label: 'Semua Bab (10)' },
            { id: 'world' as const, label: 'Sejarah Dunia' },
            { id: 'indonesia' as const, label: 'Sepak Bola Indonesia' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterScope(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                filterScope === tab.id
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-500">
          Pilih bab di sebelah kiri untuk membaca ringkasan fakta penting.
        </p>
      </div>

      {/* Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Timeline List */}
        <aside className="lg:col-span-4 space-y-2">
          {visibleModules.map((mod) => {
            const isSelected = mod.id === activeModule.id;
            const isRead = readIds.has(mod.id);
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => handleSelectModule(mod.id)}
                className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                  isSelected
                    ? 'bg-emerald-50 border-emerald-500 text-slate-900 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-lg font-mono text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 ${
                    isSelected
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {mod.order}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                      {mod.keyYear}
                    </span>
                    {isRead && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    )}
                  </div>
                  <h3 className="font-display text-sm font-bold text-slate-900 mt-0.5">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                    {mod.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </aside>

        {/* Active Module Reader */}
        <article className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-emerald-700">
              <Calendar className="w-4 h-4" />
              <span>Bab {activeModule.order}</span>
              <span>·</span>
              <span>{activeModule.era}</span>
              <span>·</span>
              <span>{activeModule.keyYear}</span>
            </div>
            <h2 className="font-display text-2xl font-extrabold text-slate-900">
              {activeModule.title}
            </h2>
            <p className="text-sm font-medium text-slate-500">
              {activeModule.subtitle}
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-600 mb-2">
              <BookOpen className="w-4 h-4 text-emerald-600" />
              <span>Ringkasan Sejarah</span>
            </div>
            <p className="text-sm sm:text-base text-slate-800 leading-relaxed">
              {activeModule.summary}
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-sm font-bold uppercase tracking-wide text-slate-700">
              Fakta Kunci yang Wajib Diingat
            </h3>
            <ul className="space-y-2">
              {activeModule.keyFacts.map((fact, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-sm text-slate-700 bg-emerald-50/50 border border-emerald-100 rounded-xl px-4 py-3"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-3">
            <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900">
              <span className="font-bold">Tips Kuis QUICKPASS: </span>
              {activeModule.quizHints}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <div className="flex items-center gap-2">
              {activeModule.order > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    handleSelectModule(
                      FOOTBALL_HISTORY_MODULES[activeModule.order - 2].id
                    )
                  }
                  className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Bab Sebelumnya
                </button>
              )}
              {activeModule.order < FOOTBALL_HISTORY_MODULES.length && (
                <button
                  type="button"
                  onClick={() =>
                    handleSelectModule(
                      FOOTBALL_HISTORY_MODULES[activeModule.order].id
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white cursor-pointer"
                >
                  Lanjut Bab {activeModule.order + 1}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onStartFootballHistoryQuiz}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Uji Pemahaman di Lapangan
            </button>
          </div>
        </article>
      </div>
    </main>
  );
}
