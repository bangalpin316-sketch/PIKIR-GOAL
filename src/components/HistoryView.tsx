import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Play,
  Search,
  Trophy,
  XCircle,
} from 'lucide-react';
import { SUBJECTS } from '../data/subjects';
import { GameAttempt, SubjectId } from '../types/game';
import { formatDateTimeID, formatScore } from '../utils/storage';

interface HistoryViewProps {
  attempts: GameAttempt[];
  onStartNewGame: () => void;
}

const MODE_LABELS: Record<string, string> = {
  classic: 'Klasik',
  material: 'Materi Guru',
  time_attack: 'Time Attack',
  perfect_pass: 'Perfect Pass',
  golden_goal: 'Golden Goal',
  survival: 'Survival',
  daily_challenge: 'Harian',
  teacher_challenge: 'Tantangan Guru',
};

export function HistoryView({ attempts, onStartNewGame }: HistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'berhasil' | 'gagal'>(
    'all'
  );

  const filteredAttempts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attempts.filter((item) => {
      if (q && !item.playerName.toLowerCase().includes(q)) return false;
      if (subjectFilter !== 'all' && item.subjectId !== subjectFilter)
        return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      return true;
    });
  }, [attempts, searchQuery, subjectFilter, statusFilter]);

  const summary = useMemo(() => {
    let highestScore = 0;
    let totalGoals = 0;
    for (const a of filteredAttempts) {
      if (a.score > highestScore) highestScore = a.score;
      if (a.status === 'berhasil') totalGoals++;
    }
    return {
      highestScore,
      totalAttempts: filteredAttempts.length,
      totalGoals,
      winRate:
        filteredAttempts.length > 0
          ? Math.round((totalGoals / filteredAttempts.length) * 100)
          : 0,
    };
  }, [filteredAttempts]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            Riwayat Permainan
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-1">
            Setiap percobaan—baik mencetak gol maupun terhenti di tengah
            operan—tersimpan lengkap berdasarkan nama siswa dan mata pelajaran.
          </p>
        </div>

        <button
          type="button"
          onClick={onStartNewGame}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Play className="w-4 h-4" />
          <span>Main Lagi</span>
        </button>
      </div>

      {/* 4 Summary KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Skor Tertinggi
          </div>
          <div className="font-mono text-2xl sm:text-3xl font-bold text-emerald-700 tabular-nums mt-1">
            {formatScore(summary.highestScore)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Total Percobaan
          </div>
          <div className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums mt-1">
            {summary.totalAttempts}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Jumlah Gol Dicetak
          </div>
          <div className="font-mono text-2xl sm:text-3xl font-bold text-amber-600 tabular-nums mt-1">
            {summary.totalGoals}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Persentase Gol
          </div>
          <div className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums mt-1">
            {summary.winRate}%
          </div>
        </div>
      </section>

      {/* Filters Toolbar */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama siswa..."
              aria-label="Cari nama siswa di riwayat"
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) =>
              setSubjectFilter(e.target.value as SubjectId | 'all')
            }
            aria-label="Filter mata pelajaran"
            className="px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="all">Semua Mata Pelajaran</option>
            {SUBJECTS.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>
        </div>

        {/* Status Segmented Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start lg:self-auto">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'berhasil', label: 'Berhasil (Gol)' },
              { id: 'gagal', label: 'Gagal' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Attempts Table / List */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {attempts.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Trophy className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              Belum Ada Riwayat Pertandingan
            </h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Mulai pertandingan pertama untuk mencatat skor, tahapan yang
              berhasil dilewati, dan gol ke dalam riwayat.
            </p>
            <button
              type="button"
              onClick={onStartNewGame}
              className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer"
            >
              Mulai Pertandingan Pertama
            </button>
          </div>
        ) : filteredAttempts.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">
              Tidak ada riwayat yang cocok dengan filter pencarian.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSubjectFilter('all');
                setStatusFilter('all');
              }}
              className="text-sm font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              Reset filter
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-4 sm:px-6">Nama Pemain</th>
                  <th className="py-3.5 px-4">Mapel / Mode</th>
                  <th className="py-3.5 px-4">Waktu Main</th>
                  <th className="py-3.5 px-4 text-right">Skor</th>
                  <th className="py-3.5 px-4 text-center">Tahap Selesai</th>
                  <th className="py-3.5 px-4 text-center">Tahap Gagal</th>
                  <th className="py-3.5 px-4 sm:px-6">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredAttempts.map((item) => {
                  const isWin = item.status === 'berhasil';
                  const modeLabel = item.mode ? MODE_LABELS[item.mode] : null;
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3.5 px-4 sm:px-6 font-semibold text-slate-900">
                        <button
                          type="button"
                          onClick={() => setSearchQuery(item.playerName)}
                          title="Filter riwayat siswa ini"
                          className="text-left hover:text-emerald-700 hover:underline cursor-pointer"
                        >
                          {item.playerName}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        <div>{item.subjectName}</div>
                        {(modeLabel || item.materialTitle) && (
                          <div className="text-[11px] text-slate-500">
                            {item.materialTitle || modeLabel}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 text-xs whitespace-nowrap">
                        {formatDateTimeID(item.playedAt)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {formatScore(item.score)}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono font-semibold text-slate-800 tabular-nums">
                        {item.lastCompletedStage} / 10
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono text-slate-600 tabular-nums">
                        {item.failedStage ? `Tahap ${item.failedStage}` : '—'}
                      </td>
                      <td className="py-3.5 px-4 sm:px-6 whitespace-nowrap">
                        {isWin ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>Berhasil (Gol)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                            <XCircle className="w-4 h-4 shrink-0" />
                            <span>
                              Gagal (
                              {item.failureReason === 'waktu_habis'
                                ? 'Waktu Habis'
                                : 'Salah'}
                              )
                            </span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
