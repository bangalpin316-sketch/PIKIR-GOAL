import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Flame,
  GraduationCap,
  History,
  KeyRound,
  MessageSquare,
  ShieldCheck,
  Swords,
  Target,
  Trophy,
  User,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { GamePage, GlobalStats, STAGE_TIME_LIMITS } from '../types/game';
import { formatScore } from '../utils/storage';

interface HomeViewProps {
  stats: GlobalStats;
  onStartSetup: () => void;
  onNavigate: (page: GamePage) => void;
}

export function HomeView({ stats, onStartSetup, onNavigate }: HomeViewProps) {
  const { isTeacher } = useAuth();
  const [imgError, setImgError] = useState(false);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12">
      {/* Hero 2-Column Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 shadow-sm">
          <div className="space-y-5">
            <div className="text-xs font-semibold tracking-wide text-emerald-700">
              Platform Sepak Bola Edukatif 2,5D Third-Person · 10 Tahapan Operan
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.1] text-balance">
              Susun 10 Operan Cepat, Cetak Gol Pengetahuan.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
              PIKIRGOAL menghadirkan pertandingan sepak bola 2,5D sudut pandang
              third-person di stadion lengkap dengan animasi operan, tekel lawan,
              kiper, mode tantangan, duel 1v1 online, serta materi interaktif dari
              guru.
            </p>
          </div>

          <div className="pt-8 space-y-5">
            <div className="flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={onStartSetup}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 text-base font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <span>Mulai Pertandingan</span>
                <ArrowRight className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('multiplayer')}
                className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <Swords className="w-4 h-4 text-amber-700" />
                <span>Duel 1 vs 1</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
              >
                <History className="w-4 h-4" />
                <span>Riwayat Permainan</span>
              </button>
            </div>

            {stats.totalGames > 0 && (
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-500">
                <span>
                  <strong className="text-slate-900 tabular-nums">
                    {stats.totalGames}
                  </strong>{' '}
                  laga dimainkan
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-slate-900 tabular-nums">
                    {stats.uniquePlayers}
                  </strong>{' '}
                  siswa tercatat
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Rekor tertinggi{' '}
                  <strong className="text-emerald-700 tabular-nums">
                    {formatScore(stats.highestScore)}
                  </strong>{' '}
                  poin
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Hero Visual */}
        <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-200 bg-emerald-950 min-h-[260px] lg:min-h-full">
          {!imgError ? (
            <img
              src="/src/assets/images/hero_stadium_pikirgoal_1796159563318.jpg"
              alt="Ilustrasi pertandingan sepak bola PIKIRGOAL menuju gawang"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover lg:h-full"
            />
          ) : (
            <div className="w-full h-full min-h-[300px] bg-gradient-to-br from-emerald-800 via-emerald-900 to-slate-900 flex flex-col items-center justify-center p-8 text-center text-white">
              <Target className="w-14 h-14 text-emerald-300 mb-3" />
              <p className="font-display text-2xl font-bold">
                Arena Stadion PIKIRGOAL
              </p>
              <p className="text-sm text-emerald-100 mt-1">
                10 Tahapan Operan Menuju Gawang
              </p>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-6">
            <p className="text-sm font-semibold text-white">
              Setiap jawaban benar mengirim umpan terukur ke rekan setim
              berikutnya.
            </p>
            <p className="text-xs text-slate-200 mt-1">
              Operan 1–9 semakin cepat · Tahap 10 tuntaskan 5 tendangan dalam 60
              detik.
            </p>
          </div>
        </div>
      </section>

      {/* Platform Feature Access Grid */}
      <section aria-label="Fitur platform PIKIRGOAL" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Mode Bermain & Pusat Pembelajaran
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Pilih cara bermain, tantang teman secara langsung, pelajari sejarah
              sepak bola, atau masukkan kode materi dari guru.
            </p>
          </div>
          {isTeacher && (
            <button
              type="button"
              onClick={() => onNavigate('teacher')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer self-start sm:self-auto"
            >
              <GraduationCap className="w-4 h-4 text-emerald-400" />
              <span>Buka Panel Guru & AI Quiz</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('challenge')}
            className="text-left bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 space-y-2.5 transition-all hover:shadow-sm cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <Flame className="w-5 h-5" />
            </div>
            <div className="font-display text-base font-bold text-slate-900">
              Mode Tantangan (6 Mode)
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Uji adrenalin lewat Time Attack, Perfect Pass, Golden Goal,
              Survival, Tantangan Harian, dan Tantangan Guru berhadiah XP &
              lencana.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('multiplayer')}
            className="text-left bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 space-y-2.5 transition-all hover:shadow-sm cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Swords className="w-5 h-5" />
            </div>
            <div className="font-display text-base font-bold text-slate-900">
              Multiplayer 1 vs 1 Online
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Buat ruang, bagikan tautan undangan, atau cari lawan acak dalam
              pertandingan kuis sepak bola real-time di stadion 3D.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('football_history')}
            className="text-left bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 space-y-2.5 transition-all hover:shadow-sm cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="font-display text-base font-bold text-slate-900">
              Pusat Belajar Sejarah Sepak Bola
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Pelajari perjalanan sepak bola dari era kuno, berdirinya FIFA &
              PSSI, hingga Piala Dunia dan teknologi VAR lalu taklukkan kuisnya.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('setup')}
            className="text-left bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 space-y-2.5 transition-all hover:shadow-sm cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="font-display text-base font-bold text-slate-900">
              Materi & Kode Akses Guru
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Masukkan kode unik atau buka tautan materi dari guru untuk bermain
              menggunakan bank soal yang dikurasi sesuai kelasmu.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('chat')}
            className="text-left bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 space-y-2.5 transition-all hover:shadow-sm cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="font-display text-base font-bold text-slate-900">
              Chat Real-Time & Tantang Teman
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Diskusi di kanal Global, Kelas, Tantangan, dan Pesan Pribadi yang
              dilengkapi filter otomatis dan moderasi guru.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="text-left bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-5 space-y-2.5 transition-all hover:shadow-sm cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center">
              <User className="w-5 h-5" />
            </div>
            <div className="font-display text-base font-bold text-slate-900">
              Profil & Avatar Pemain 3D
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Atur karakter pria/wanita, gaya rambut, warna jersey, nomor
              punggung, sepatu, dan bingkai profil yang tampil langsung di arena.
            </p>
          </button>
        </div>
      </section>

      {/* 4-Column Core Mechanics Strip */}
      <section
        aria-label="Aturan utama permainan"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Target className="w-5 h-5" />
          </div>
          <h2 className="font-display text-base font-bold text-slate-900">
            10 Tahapan Operan
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Tahap 1–9 berupa satu pertanyaan per operan bola. Satu kesalahan
            langsung menghentikan serangan.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Waktu Makin Ketat
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Dimulai 30 detik pada Operan 1 dan terus menyusut hingga 10 detik pada
            Operan 9. Jawab cepat untuk bonus!
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center">
            <Trophy className="w-5 h-5" />
          </div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Area Tendangan Akhir
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Pada Tahap 10, jawab 5 pertanyaan beruntun dalam 60 detik untuk
            menaklukkan kiper dan mencetak gol.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="font-display text-base font-bold text-slate-900">
            11 Mata Pelajaran
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            PPKn, Sejarah, Sejarah Sepak Bola, Matematika, Bahasa, IPA, Geografi,
            Ekonomi, Sosiologi, hingga materi guru.
          </p>
        </div>
      </section>

      {/* Stage Time Limit Progression Breakdown */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Skema Batas Waktu Bertingkat
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Semakin dekat ke kotak penalti lawan, semakin cepat keputusan yang
              harus diambil siswa.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Total 14 soal unik per sesi · Tanpa pengulangan
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2.5">
          {STAGE_TIME_LIMITS.map((limit, idx) => {
            const stageNum = idx + 1;
            const isFinal = stageNum === 10;
            return (
              <div
                key={stageNum}
                className={`rounded-xl p-3 border text-center ${
                  isFinal
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                <div className="text-xs font-medium text-slate-500">
                  {isFinal ? 'Tahap 10' : `Operan ${stageNum}`}
                </div>
                <div className="font-mono text-lg font-bold tabular-nums mt-0.5">
                  {limit}d
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {isFinal ? '5 Soal Gol' : '1 Soal'}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
