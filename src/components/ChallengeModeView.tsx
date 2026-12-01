import { useEffect, useState } from 'react';
import {
  Award,
  Flame,
  Play,
  Sparkles,
  Target,
  Timer,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  buildDailyChallengeQuestions,
  buildMixedOrSubjectPool,
  CHALLENGE_MODES,
} from '../data/challenges';
import { SUBJECTS, getSubjectById } from '../data/subjects';
import {
  getMaterialQuestions,
  listAccessibleMaterials,
} from '../services/firestoreService';
import type {
  GameMode,
  LearningMaterial,
  Question,
  SubjectId,
  SubjectInfo,
} from '../types/game';

interface ChallengeModeViewProps {
  onStartChallenge: (params: {
    mode: GameMode;
    subject: SubjectInfo;
    questions?: Question[];
    material?: LearningMaterial;
  }) => void;
}

export function ChallengeModeView({
  onStartChallenge,
}: ChallengeModeViewProps) {
  const { profile } = useAuth();
  const [selectedSubjectId, setSelectedSubjectId] =
    useState<SubjectId>('pengetahuan_umum');
  const [teacherMaterials, setTeacherMaterials] = useState<LearningMaterial[]>(
    []
  );
  const [loadingMatId, setLoadingMatId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    listAccessibleMaterials(profile.className, profile.uid)
      .then((mats) => setTeacherMaterials(mats.slice(0, 6)))
      .catch(() => {});
  }, [profile?.uid, profile?.className]);

  const handleLaunchMode = (modeId: Exclude<GameMode, 'classic' | 'material'>) => {
    setErrorMsg(null);
    const chosenSubject = getSubjectById(selectedSubjectId) || SUBJECTS[0];

    if (modeId === 'daily_challenge') {
      onStartChallenge({
        mode: 'daily_challenge',
        subject: {
          ...chosenSubject,
          name: 'Daily Challenge (Lintas Mapel)',
          shortName: 'Harian',
        },
        questions: buildDailyChallengeQuestions(),
      });
      return;
    }

    if (modeId === 'survival' || modeId === 'time_attack') {
      onStartChallenge({
        mode: modeId,
        subject: chosenSubject,
        questions: buildMixedOrSubjectPool(chosenSubject.id, 30),
      });
      return;
    }

    if (modeId === 'teacher_challenge') {
      if (teacherMaterials.length > 0) {
        void handlePlayTeacherMaterial(teacherMaterials[0]);
      } else {
        setErrorMsg(
          'Belum ada materi Teacher Challenge yang diterbitkan guru untuk Anda saat ini. Pilih mode tantangan lain atau masukkan kode materi di halaman Persiapan.'
        );
      }
      return;
    }

    // perfect_pass & golden_goal use standard subject pool
    onStartChallenge({
      mode: modeId,
      subject: chosenSubject,
    });
  };

  const handlePlayTeacherMaterial = async (mat: LearningMaterial) => {
    setLoadingMatId(mat.id);
    setErrorMsg(null);
    try {
      const qs = await getMaterialQuestions(mat.id, true);
      if (qs.length === 0) {
        setErrorMsg('Materi guru ini belum memiliki soal yang disetujui.');
        return;
      }
      const subj = getSubjectById(mat.subjectId) || SUBJECTS[0];
      onStartChallenge({
        mode: 'teacher_challenge',
        subject: { ...subj, name: mat.subjectName },
        questions: qs,
        material: mat,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat soal materi guru.'
      );
    } finally {
      setLoadingMatId(null);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header Banner */}
      <section className="bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 rounded-2xl p-6 sm:p-8 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <Flame className="w-4 h-4" />
            <span>Arena Mode Tantangan PIKIRGOAL</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
            6 Misi Spesial untuk Menguji Refleks, Akurasi & Mental Juara
          </h1>
          <p className="text-sm text-slate-300">
            Pilih mata pelajaran favorit Anda, selesaikan tantangan unik, dan kumpulkan XP, lencana eksklusif, gelar pemain, serta bingkai profil.
          </p>
        </div>

        <div className="bg-white/10 border border-white/15 rounded-2xl p-4 min-w-[260px] space-y-2">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            Mata Pelajaran Tantangan
          </label>
          <select
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value as SubjectId)}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-white/20 text-sm font-semibold text-white"
          >
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          {profile && (
            <div className="flex items-center justify-between text-xs text-slate-300 pt-1">
              <span>XP Anda: {profile.xp}</span>
              <span>{profile.badges.length} Lencana</span>
            </div>
          )}
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs font-semibold text-amber-900">
          {errorMsg}
        </div>
      )}

      {/* 6 Challenge Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {CHALLENGE_MODES.map((mode) => (
          <article
            key={mode.id}
            className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow"
          >
            <div>
              <div
                className={`bg-gradient-to-r ${mode.accentClass} p-5 text-white space-y-1`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider opacity-90">
                  <span>{mode.tagline}</span>
                  <span>+{mode.rewardXpBonus} XP</span>
                </div>
                <h2 className="font-display text-xl font-extrabold">
                  {mode.name}
                </h2>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {mode.description}
                </p>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                    <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                      <Target className="w-3 h-3" />
                      Target
                    </div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {mode.targetLabel}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                    <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                      <Timer className="w-3 h-3" />
                      Timer
                    </div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {mode.timerLabel}
                    </div>
                  </div>
                </div>

                <ul className="space-y-1.5 text-xs text-slate-600">
                  {mode.rules.map((r, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>

                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-center gap-2 text-xs text-amber-900">
                  <Award className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Hadiah Lencana: <strong>{mode.rewardBadgeName}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="px-5 pb-5">
              <button
                type="button"
                onClick={() => handleLaunchMode(mode.id)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white text-sm font-bold transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Mulai {mode.name}
              </button>
            </div>
          </article>
        ))}
      </section>

      {/* Teacher Challenges List if available */}
      {teacherMaterials.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-sky-600" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              Daftar Teacher Challenge Tersedia ({teacherMaterials.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {teacherMaterials.map((mat) => (
              <div
                key={mat.id}
                className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50"
              >
                <div>
                  <div className="text-[11px] font-bold text-sky-700">
                    {mat.subjectName} · Guru: {mat.ownerName}
                  </div>
                  <h3 className="font-display text-sm font-bold text-slate-900 mt-0.5">
                    {mat.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-600 line-clamp-2">
                  {mat.description || 'Tantangan materi pembelajaran dari guru.'}
                </p>
                <button
                  type="button"
                  disabled={loadingMatId === mat.id}
                  onClick={() => void handlePlayTeacherMaterial(mat)}
                  className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
                >
                  {loadingMatId === mat.id ? 'Memuat...' : `Mainkan (${mat.questionCount} Soal)`}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
