import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Clock,
  Filter,
  Search,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { SUBJECTS } from '../data/subjects';
import {
  listAllAttemptsForTeacher,
  listMultiplayerMatches,
} from '../services/firestoreService';
import type { GameAttempt, MultiplayerMatchRecord } from '../types/game';

export function StudentReportView() {
  const [attempts, setAttempts] = useState<GameAttempt[]>([]);
  const [matches, setMatches] = useState<MultiplayerMatchRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [classFilter, setClassFilter] = useState<string>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [materialFilter, setMaterialFilter] = useState<string>('all');
  const [studentQuery, setStudentQuery] = useState<string>('');
  const [subTab, setSubTab] = useState<'attempts' | 'summary' | 'multiplayer'>(
    'attempts'
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      listAllAttemptsForTeacher(),
      listMultiplayerMatches(undefined, true),
    ])
      .then(([att, mp]) => {
        if (!active) return;
        setAttempts(att);
        setMatches(mp);
      })
      .catch(() => {
        // Handled cleanly in empty state
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    attempts.forEach((a) => {
      if (a.className?.trim()) set.add(a.className.trim());
    });
    return Array.from(set).sort();
  }, [attempts]);

  const uniqueMaterials = useMemo(() => {
    const map = new Map<string, string>();
    attempts.forEach((a) => {
      if (a.materialId && a.materialTitle) {
        map.set(a.materialId, a.materialTitle);
      }
    });
    return Array.from(map.entries());
  }, [attempts]);

  const filteredAttempts = useMemo(() => {
    return attempts.filter((a) => {
      if (classFilter !== 'all' && (a.className || '') !== classFilter) {
        return false;
      }
      if (subjectFilter !== 'all' && a.subjectId !== subjectFilter) {
        return false;
      }
      if (materialFilter !== 'all' && (a.materialId || '') !== materialFilter) {
        return false;
      }
      if (
        studentQuery.trim() &&
        !a.playerName.toLowerCase().includes(studentQuery.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [attempts, classFilter, subjectFilter, materialFilter, studentQuery]);

  const studentSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        playerName: string;
        className: string;
        totalAttempts: number;
        highestScore: number;
        highestStage: number;
        wins: number;
        failures: number;
        totalDuration: number;
      }
    >();

    for (const a of filteredAttempts) {
      const key = a.userId || a.playerName;
      const cur = map.get(key) || {
        key,
        playerName: a.playerName,
        className: a.className || '-',
        totalAttempts: 0,
        highestScore: 0,
        highestStage: 0,
        wins: 0,
        failures: 0,
        totalDuration: 0,
      };
      cur.totalAttempts += 1;
      cur.highestScore = Math.max(cur.highestScore, a.score);
      cur.highestStage = Math.max(cur.highestStage, a.lastCompletedStage);
      if (a.status === 'berhasil') cur.wins += 1;
      else cur.failures += 1;
      cur.totalDuration += a.durationSeconds || 0;
      map.set(key, cur);
    }

    return Array.from(map.values()).sort(
      (a, b) => b.highestScore - a.highestScore
    );
  }, [filteredAttempts]);

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (subjectFilter !== 'all' && m.subjectId !== subjectFilter) {
        return false;
      }
      if (studentQuery.trim()) {
        const q = studentQuery.trim().toLowerCase();
        if (
          !m.player1Name.toLowerCase().includes(q) &&
          !m.player2Name.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [matches, subjectFilter, studentQuery]);

  const totalWins = filteredAttempts.filter((a) => a.status === 'berhasil').length;

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-500">
            Total Percobaan
          </p>
          <p className="font-mono text-2xl font-extrabold text-slate-900 mt-1">
            {filteredAttempts.length}
          </p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-500">
            Siswa Terdata
          </p>
          <p className="font-mono text-2xl font-extrabold text-slate-900 mt-1">
            {studentSummaries.length}
          </p>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-emerald-700">
            Laga Berhasil / Gol
          </p>
          <p className="font-mono text-2xl font-extrabold text-emerald-800 mt-1">
            {totalWins}
          </p>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-amber-700">
            Duel Multiplayer 1v1
          </p>
          <p className="font-mono text-2xl font-extrabold text-amber-800 mt-1">
            {filteredMatches.length}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={studentQuery}
            onChange={(e) => setStudentQuery(e.target.value)}
            placeholder="Cari nama siswa..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-emerald-600"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
          >
            <option value="all">Semua Kelas</option>
            {uniqueClasses.map((cls) => (
              <option key={cls} value={cls}>
                Kelas {cls}
              </option>
            ))}
          </select>
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
        >
          <option value="all">Semua Mata Pelajaran</option>
          {SUBJECTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={materialFilter}
          onChange={(e) => setMaterialFilter(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
        >
          <option value="all">Semua Materi / Mode</option>
          {uniqueMaterials.map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </div>

      {/* View Switcher */}
      <div className="inline-flex rounded-xl bg-slate-100 p-1">
        {[
          { id: 'attempts' as const, label: 'Riwayat Per Percobaan', icon: BarChart3 },
          { id: 'summary' as const, label: 'Rekap Per Siswa', icon: Users },
          { id: 'multiplayer' as const, label: 'Riwayat Duel 1 vs 1', icon: Swords },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                subTab === t.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">
          Memuat data laporan belajar siswa...
        </div>
      ) : subTab === 'attempts' ? (
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3 font-bold">Siswa</th>
                <th className="px-4 py-3 font-bold">Kelas</th>
                <th className="px-4 py-3 font-bold">Mapel & Materi</th>
                <th className="px-4 py-3 font-bold">Skor</th>
                <th className="px-4 py-3 font-bold">Tahap</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold">Durasi</th>
                <th className="px-4 py-3 font-bold">Waktu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredAttempts.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Belum ada data percobaan siswa yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                filteredAttempts.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold text-slate-900">
                      {a.playerName}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {a.className || '-'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">
                        {a.subjectName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {a.materialTitle
                          ? `Materi: ${a.materialTitle}`
                          : `Mode: ${a.mode || 'classic'}`}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">
                      {a.score}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">
                      {a.lastCompletedStage}/10
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-bold ${
                          a.status === 'berhasil'
                            ? 'text-emerald-700'
                            : 'text-red-600'
                        }`}
                      >
                        {a.status === 'berhasil' ? 'Berhasil (Gol)' : 'Gagal'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {a.durationSeconds || 0}d
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(a.playedAt).toLocaleDateString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : subTab === 'summary' ? (
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3 font-bold">Nama Siswa</th>
                <th className="px-4 py-3 font-bold">Kelas</th>
                <th className="px-4 py-3 font-bold">Percobaan</th>
                <th className="px-4 py-3 font-bold">Skor Tertinggi</th>
                <th className="px-4 py-3 font-bold">Tahap Tertinggi</th>
                <th className="px-4 py-3 font-bold">Berhasil</th>
                <th className="px-4 py-3 font-bold">Gagal</th>
                <th className="px-4 py-3 font-bold">Total Durasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {studentSummaries.map((s) => (
                <tr key={s.key} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-bold text-slate-900">
                    {s.playerName}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{s.className}</td>
                  <td className="px-4 py-3 font-mono">{s.totalAttempts}</td>
                  <td className="px-4 py-3 font-mono font-bold text-emerald-700">
                    {s.highestScore}
                  </td>
                  <td className="px-4 py-3 font-mono">{s.highestStage}/10</td>
                  <td className="px-4 py-3 font-mono text-emerald-700">
                    {s.wins}
                  </td>
                  <td className="px-4 py-3 font-mono text-red-600">
                    {s.failures}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-600">
                    {s.totalDuration} detik
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3 font-bold">Kode Room</th>
                <th className="px-4 py-3 font-bold">Mata Pelajaran</th>
                <th className="px-4 py-3 font-bold">Pemain 1</th>
                <th className="px-4 py-3 font-bold">Pemain 2</th>
                <th className="px-4 py-3 font-bold">Pemenang</th>
                <th className="px-4 py-3 font-bold">Durasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredMatches.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Belum ada riwayat duel 1 vs 1 tercatat.
                  </td>
                </tr>
              ) : (
                filteredMatches.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">
                      {m.roomCode}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {m.subjectName}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900">
                        {m.player1Name}
                      </span>{' '}
                      <span className="font-mono text-emerald-700">
                        ({m.player1Score})
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900">
                        {m.player2Name}
                      </span>{' '}
                      <span className="font-mono text-emerald-700">
                        ({m.player2Score})
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-amber-700">
                      <span className="inline-flex items-center gap-1">
                        <Trophy className="w-3.5 h-3.5" />
                        {m.winnerId === 'draw'
                          ? 'Seri'
                          : m.winnerId === m.player1Id
                            ? m.player1Name
                            : m.player2Name}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">
                      {m.durationSeconds}d
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
