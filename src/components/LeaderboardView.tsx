import { useEffect, useMemo, useState } from 'react';
import { Award, Globe2, Play, Search, Trophy } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SUBJECTS } from '../data/subjects';
import {
  getCurrentMonthKey,
  getCurrentWeekKey,
  listLeaderboardEntries,
} from '../services/firestoreService';
import type {
  GameAttempt,
  LeaderboardEntryRecord,
  SubjectId,
} from '../types/game';
import {
  formatScore,
  getOverallLeaderboard,
  getSubjectLeaderboard,
} from '../utils/storage';
import { SubjectIcon } from './SubjectIcon';

interface LeaderboardViewProps {
  attempts: GameAttempt[];
  onStartNewGame: () => void;
}

interface UnifiedLeaderboardRow {
  key: string;
  playerName: string;
  username?: string;
  className: string;
  displayScore: number;
  highestScore: number;
  totalWins: number;
  totalGames: number;
  highestStage: number;
}

export function LeaderboardView({
  attempts,
  onStartNewGame,
}: LeaderboardViewProps) {
  const { profile } = useAuth();
  const [mode, setMode] = useState<'overall' | 'subject'>('overall');
  const [selectedSubject, setSelectedSubject] = useState<SubjectId>('ppkn');
  const [timeframe, setTimeframe] = useState<'all_time' | 'weekly' | 'monthly'>(
    'all_time'
  );
  const [sortBy, setSortBy] = useState<'score' | 'wins' | 'games'>('score');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [cloudEntries, setCloudEntries] = useState<LeaderboardEntryRecord[]>(
    []
  );
  const [loadingCloud, setLoadingCloud] = useState(false);

  const scope = mode === 'overall' ? 'overall' : selectedSubject;

  useEffect(() => {
    if (!profile) {
      setCloudEntries([]);
      return;
    }
    let active = true;
    setLoadingCloud(true);
    listLeaderboardEntries(scope)
      .then((rows) => {
        if (active) setCloudEntries(rows);
      })
      .catch(() => {
        if (active) setCloudEntries([]);
      })
      .finally(() => {
        if (active) setLoadingCloud(false);
      });
    return () => {
      active = false;
    };
  }, [profile?.uid, scope]);

  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    cloudEntries.forEach((e) => {
      if (e.className?.trim()) set.add(e.className.trim());
    });
    return Array.from(set).sort();
  }, [cloudEntries]);

  const rows: UnifiedLeaderboardRow[] = useMemo(() => {
    const weekKey = getCurrentWeekKey();
    const monthKey = getCurrentMonthKey();

    let list: UnifiedLeaderboardRow[];

    if (profile && cloudEntries.length > 0) {
      list = cloudEntries
        .filter((e) => {
          if (timeframe === 'weekly' && e.weekKey !== weekKey) return false;
          if (timeframe === 'monthly' && e.monthKey !== monthKey) return false;
          if (classFilter !== 'all' && (e.className || '') !== classFilter) {
            return false;
          }
          return true;
        })
        .map((e) => {
          const displayScore =
            timeframe === 'weekly'
              ? e.weeklyScore
              : timeframe === 'monthly'
                ? e.monthlyScore
                : e.highestScore;
          return {
            key: e.id,
            playerName: e.playerName,
            username: e.username,
            className: e.className || '-',
            displayScore,
            highestScore: e.highestScore,
            totalWins: e.totalWins,
            totalGames: e.totalGames,
            highestStage: e.highestStage,
          };
        });
    } else {
      const localRows =
        mode === 'overall'
          ? getOverallLeaderboard(searchQuery, attempts)
          : getSubjectLeaderboard(selectedSubject, searchQuery, attempts);
      list = localRows.map((r) => ({
        key: r.playerName,
        playerName: r.playerName,
        className: '-',
        displayScore: r.highestScore,
        highestScore: r.highestScore,
        totalWins: r.totalGoals,
        totalGames: r.totalGames,
        highestStage: r.highestStage,
      }));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.playerName.toLowerCase().includes(q) ||
          (r.username && r.username.toLowerCase().includes(q))
      );
    }

    list.sort((a, b) => {
      if (sortBy === 'wins') return b.totalWins - a.totalWins || b.displayScore - a.displayScore;
      if (sortBy === 'games') return b.totalGames - a.totalGames || b.displayScore - a.displayScore;
      return b.displayScore - a.displayScore || b.totalWins - a.totalWins;
    });

    return list;
  }, [
    profile,
    cloudEntries,
    mode,
    selectedSubject,
    timeframe,
    sortBy,
    classFilter,
    searchQuery,
    attempts,
  ]);

  const activeSubjectInfo = SUBJECTS.find((s) => s.id === selectedSubject);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase text-emerald-700 mb-1">
            <Globe2 className="w-4 h-4" />
            <span>{profile ? 'Leaderboard Online Cloud' : 'Leaderboard Lokal'}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            Papan Peringkat (Leaderboard)
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-1">
            Bandingkan peringkat keseluruhan, per mata pelajaran, per kelas, mingguan, bulanan, total kemenangan, dan jumlah permainan.
          </p>
        </div>

        <button
          type="button"
          onClick={onStartNewGame}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Play className="w-4 h-4" />
          <span>Cetak Skor Baru</span>
        </button>
      </div>

      {/* Filters & Controls */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {/* Scope Toggle */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setMode('overall')}
                className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'overall'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Keseluruhan
              </button>
              <button
                type="button"
                onClick={() => setMode('subject')}
                className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'subject'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Per Mata Pelajaran
              </button>
            </div>

            {/* Timeframe Toggle */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {[
                { id: 'all_time' as const, label: 'Semua Waktu' },
                { id: 'weekly' as const, label: 'Mingguan' },
                { id: 'monthly' as const, label: 'Bulanan' },
              ].map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTimeframe(tf.id)}
                  className={`px-3 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    timeframe === tf.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {uniqueClasses.length > 0 && (
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="px-3 py-2.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
              >
                <option value="all">Semua Kelas</option>
                {uniqueClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls}
                  </option>
                ))}
              </select>
            )}

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'score' | 'wins' | 'games')
              }
              className="px-3 py-2.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="score">Urut: Skor Tertinggi</option>
              <option value="wins">Urut: Total Kemenangan</option>
              <option value="games">Urut: Jumlah Permainan</option>
            </select>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama siswa..."
                aria-label="Cari nama siswa di leaderboard"
                className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        </div>

        {/* Subject Selector Strip */}
        {mode === 'subject' && (
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="text-xs font-semibold text-slate-500">
              Pilih Mata Pelajaran:
            </div>
            <div className="flex flex-wrap gap-2">
              {SUBJECTS.map((sub) => {
                const active = sub.id === selectedSubject;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSelectedSubject(sub.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <SubjectIcon iconKey={sub.iconKey} className="w-3.5 h-3.5" />
                    <span>{sub.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Leaderboard Table */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-600" />
            <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
              {mode === 'overall'
                ? 'Peringkat Keseluruhan'
                : `Peringkat: ${activeSubjectInfo?.name}`}
              {timeframe === 'weekly'
                ? ' · Mingguan'
                : timeframe === 'monthly'
                  ? ' · Bulanan'
                  : ''}
            </h2>
          </div>
          <span className="text-xs font-medium text-slate-500">
            {loadingCloud ? 'Memuat...' : `${rows.length} pemain ditampilkan`}
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Award className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="font-display text-lg font-bold text-slate-900">
              Belum Ada Peringkat Tercatat
            </h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Selesaikan satu pertandingan untuk menempatkan nama Anda di papan peringkat ini.
            </p>
            <button
              type="button"
              onClick={onStartNewGame}
              className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer"
            >
              Mulai Bermain Sekarang
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-4 sm:px-6 w-20">Peringkat</th>
                  <th className="py-3.5 px-4">Nama Pemain</th>
                  <th className="py-3.5 px-4">Kelas</th>
                  <th className="py-3.5 px-4 text-right">
                    {timeframe === 'all_time' ? 'Skor Tertinggi' : 'Poin Periode'}
                  </th>
                  <th className="py-3.5 px-4 text-center">Permainan</th>
                  <th className="py-3.5 px-4 text-center">Tahap Tertinggi</th>
                  <th className="py-3.5 px-4 sm:px-6 text-center">Menang / Gol</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {rows.map((row, idx) => {
                  const rank = idx + 1;
                  return (
                    <tr
                      key={row.key}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3.5 px-4 sm:px-6 font-mono font-bold tabular-nums">
                        <span
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-lg text-xs ${
                            rank === 1
                              ? 'bg-amber-100 text-amber-900'
                              : rank === 2
                                ? 'bg-slate-200 text-slate-900'
                                : rank === 3
                                  ? 'bg-orange-100 text-orange-900'
                                  : 'text-slate-600'
                          }`}
                        >
                          #{rank}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900">
                        <div>{row.playerName}</div>
                        {row.username && (
                          <div className="text-[11px] font-normal text-slate-500">
                            @{row.username}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                        {row.className}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-base font-bold text-emerald-700 tabular-nums">
                        {formatScore(row.displayScore)}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono text-slate-700 tabular-nums">
                        {row.totalGames}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono font-semibold text-slate-800 tabular-nums">
                        Tahap {row.highestStage} / 10
                      </td>
                      <td className="py-3.5 px-4 sm:px-6 text-center font-mono font-semibold text-amber-700 tabular-nums">
                        {row.totalWins}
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
