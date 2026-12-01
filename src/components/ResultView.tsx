import {
  CheckCircle2,
  History,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { GameAttempt, GamePage } from '../types/game';
import {
  formatDateTimeID,
  formatScore,
  getPlayerBestScore,
} from '../utils/storage';

interface ResultViewProps {
  attempt: GameAttempt;
  allAttempts: GameAttempt[];
  onPlayAgainSameSetup: () => void;
  onChangeSetup: () => void;
  onNavigate: (page: GamePage) => void;
}

const MODE_LABELS: Record<string, string> = {
  classic: 'Mode Klasik 10 Operan',
  material: 'Materi Pembelajaran Guru',
  time_attack: 'Time Attack 90 Detik',
  perfect_pass: 'Perfect Pass',
  golden_goal: 'Golden Goal',
  survival: 'Survival',
  daily_challenge: 'Tantangan Harian',
  teacher_challenge: 'Tantangan Guru',
};

export function ResultView({
  attempt,
  allAttempts,
  onPlayAgainSameSetup,
  onChangeSetup,
  onNavigate,
}: ResultViewProps) {
  const { profile } = useAuth();
  const isGoal = attempt.status === 'berhasil';
  const personalBest = getPlayerBestScore(
    attempt.playerName,
    undefined,
    allAttempts
  );
  const subjectBest = getPlayerBestScore(
    attempt.playerName,
    attempt.subjectId,
    allAttempts
  );

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 shadow-sm space-y-8">
        {/* Outcome Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div className="flex items-start gap-4">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                isGoal
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              {isGoal ? (
                <Trophy className="w-8 h-8" />
              ) : (
                <XCircle className="w-8 h-8" />
              )}
            </div>
            <div>
              <div
                className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${
                  isGoal ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {isGoal ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Berhasil · Gol Tercetak</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4" />
                    <span>
                      Gagal ·{' '}
                      {attempt.failureReason === 'waktu_habis'
                        ? 'Waktu Habis'
                        : 'Jawaban Salah'}
                    </span>
                  </>
                )}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                {isGoal
                  ? `Luar Biasa, ${attempt.playerName}!`
                  : `Pertandingan Terhenti di Tahap ${attempt.failedStage}`}
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                {attempt.subjectName}
                {attempt.materialTitle ? ` · ${attempt.materialTitle}` : ''}
                {attempt.mode && attempt.mode !== 'classic'
                  ? ` · ${MODE_LABELS[attempt.mode] || attempt.mode}`
                  : ''}{' '}
                · {formatDateTimeID(attempt.playedAt)}
              </p>
            </div>
          </div>

          <div className="bg-slate-900 text-white rounded-2xl px-6 py-4 text-left sm:text-right shrink-0">
            <div className="text-xs font-medium text-slate-300">Skor Akhir</div>
            <div className="font-mono text-3xl sm:text-4xl font-bold tabular-nums mt-0.5">
              {formatScore(attempt.score)}
            </div>
            {typeof attempt.xpEarned === 'number' && attempt.xpEarned > 0 && (
              <div className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 mt-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>+{attempt.xpEarned} XP</span>
              </div>
            )}
          </div>
        </div>

        {/* Key Match Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">
              Tahap Diselesaikan
            </div>
            <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {attempt.lastCompletedStage} / 10
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">
              Tahap Saat Gagal
            </div>
            <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {attempt.failedStage ? `Tahap ${attempt.failedStage}` : '—'}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">
              Rekor Mapel Ini
            </div>
            <div className="font-mono text-2xl font-bold text-emerald-700 tabular-nums mt-1">
              {formatScore(subjectBest)}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">
              Skor Tertinggi Anda
            </div>
            <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {formatScore(personalBest)}
            </div>
          </div>
        </div>

        {/* Score Breakdown */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Rincian Perolehan Poin
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="flex items-center justify-between sm:block">
              <span className="text-slate-500">Poin Operan & Soal</span>
              <div className="font-mono font-bold text-slate-900 tabular-nums sm:mt-0.5">
                +{formatScore(attempt.baseScore)}
              </div>
            </div>
            <div className="flex items-center justify-between sm:block">
              <span className="text-slate-500">Bonus Kecepatan</span>
              <div className="font-mono font-bold text-amber-700 tabular-nums sm:mt-0.5">
                +{formatScore(attempt.speedBonus)}
              </div>
            </div>
            <div className="flex items-center justify-between sm:block">
              <span className="text-slate-500">Bonus Gol Akhir</span>
              <div className="font-mono font-bold text-emerald-700 tabular-nums sm:mt-0.5">
                +{formatScore(attempt.goalBonus)}
              </div>
            </div>
          </div>
        </div>

        {/* Educational Review if failed */}
        {!isGoal && attempt.failedQuestionPrompt && attempt.correctAnswerText && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-1.5">
            <div className="text-xs font-bold text-amber-900 uppercase tracking-wide">
              Evaluasi Soal Terakhir (Tahap {attempt.failedStage})
            </div>
            <p className="text-sm font-semibold text-slate-900">
              {attempt.failedQuestionPrompt}
            </p>
            <p className="text-sm text-emerald-900">
              Jawaban yang tepat: <strong>{attempt.correctAnswerText}</strong>
            </p>
          </div>
        )}

        <div className="text-xs text-slate-500">
          {profile
            ? 'Hasil pertandingan, perolehan XP, dan peringkat Anda telah otomatis disinkronkan ke cloud.'
            : 'Hasil pertandingan ini telah otomatis disimpan di Riwayat Permainan browser. Masuk dengan Google untuk menyimpan ke cloud dan masuk ke laporan guru.'}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onPlayAgainSameSetup}
            className="inline-flex items-center gap-2 px-6 py-3.5 text-sm sm:text-base font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Main Kembali</span>
          </button>

          <button
            type="button"
            onClick={onChangeSetup}
            className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Ganti Pemain / Mapel</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-slate-700 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <History className="w-4 h-4" />
            <span>Lihat Riwayat</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('leaderboard')}
            className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-slate-700 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-amber-600" />
            <span>Lihat Leaderboard</span>
          </button>
        </div>
      </section>
    </main>
  );
}
