import { QUESTION_BANK } from './questions';
import type { ChallengeModeDefinition, GameMode, Question, SubjectId } from '../types/game';

export const CHALLENGE_MODES: ChallengeModeDefinition[] = [
  {
    id: 'time_attack',
    name: 'Time Attack',
    tagline: 'Kejar Waktu 90 Detik',
    description:
      'Jawab pertanyaan sebanyak mungkin sebelum jam pertandingan 90 detik habis. Setiap 10 jawaban tepat mencetak gol tambahan!',
    rules: [
      'Waktu global 90 detik untuk seluruh sesi.',
      'Jawaban salah memotong waktu 5 detik (bukan langsung gugur).',
      'Minimal 6 jawaban benar untuk meraih status Menang & lencana Kilat.',
    ],
    targetLabel: 'Minimal 6 Jawaban Benar',
    timerLabel: '90 Detik Total',
    rewardXpBonus: 120,
    rewardBadgeId: 'Sprinter Waktu',
    rewardBadgeName: 'Sprinter Waktu',
    accentClass: 'from-amber-500 to-orange-600',
  },
  {
    id: 'perfect_pass',
    name: 'Perfect Pass',
    tagline: 'Operan Sempurna Tanpa Cela',
    description:
      'Selesaikan 10 tahapan klasik dengan batas waktu lebih ketat dan pengganda skor 1,5x. Satu kesalahan menghentikan serangan.',
    rules: [
      'Waktu tiap operan dipangkas 35% (Tahap 10: 42 detik).',
      'Wajib 100% akurat tanpa satu pun kesalahan.',
      'Bonus skor x1,5 dan hadiah XP ekstra besar.',
    ],
    targetLabel: '10 Tahap Tanpa Salah',
    timerLabel: 'Ketat (65% Normal)',
    rewardXpBonus: 180,
    rewardBadgeId: 'Maestro Operan',
    rewardBadgeName: 'Maestro Operan',
    accentClass: 'from-emerald-600 to-teal-700',
  },
  {
    id: 'golden_goal',
    name: 'Golden Goal',
    tagline: 'Duel Penalti Penentu',
    description:
      'Langsung masuk ke area tendangan akhir Tahap 10! Selesaikan 5 pertanyaan penentu dalam 45 detik untuk mencetak Gol Emas.',
    rules: [
      'Mulai langsung di depan gawang (Tahap 10).',
      '5 pertanyaan beruntun dalam waktu 45 detik.',
      'Cocok untuk latihan ketenangan di momen krusial.',
    ],
    targetLabel: '5 Tembakan Akurat',
    timerLabel: '45 Detik',
    rewardXpBonus: 140,
    rewardBadgeId: 'Penentu Gol Emas',
    rewardBadgeName: 'Penentu Gol Emas',
    accentClass: 'from-yellow-500 to-amber-600',
  },
  {
    id: 'survival',
    name: 'Survival Mode',
    tagline: 'Bertahan Sejauh Mungkin',
    description:
      'Serangan berlanjut tanpa batas akhir! Waktu per operan terus menyusut hingga 8 detik. Bertahanlah hingga mencapai rekor tertinggi.',
    rules: [
      'Dimulai dengan 22 detik dan menyusut tiap operan hingga 8 detik.',
      'Minimal lolos 8 operan untuk dianggap bertahan sukses.',
      'Setiap operan menghasilkan skor bertingkat.',
    ],
    targetLabel: 'Bertahan >= 8 Operan',
    timerLabel: '22d → 8d',
    rewardXpBonus: 160,
    rewardBadgeId: 'Bintang Bertahan',
    rewardBadgeName: 'Bintang Bertahan',
    accentClass: 'from-rose-600 to-red-700',
  },
  {
    id: 'daily_challenge',
    name: 'Daily Challenge',
    tagline: 'Tantangan Harian Lintas Mapel',
    description:
      'Set soal harian yang sama untuk seluruh pemain hari ini, memadukan berbagai mata pelajaran termasuk Sejarah Sepak Bola.',
    rules: [
      '14 soal terkurasi unik berdasarkan tanggal hari ini.',
      'Menguji wawasan lintas mata pelajaran.',
      'Bonus XP Harian +150 XP saat menuntaskan gol.',
    ],
    targetLabel: '10 Tahap Lintas Mapel',
    timerLabel: 'Standar Progresif',
    rewardXpBonus: 150,
    rewardBadgeId: 'Pejuang Harian',
    rewardBadgeName: 'Pejuang Harian',
    accentClass: 'from-indigo-600 to-violet-700',
  },
  {
    id: 'teacher_challenge',
    name: 'Teacher Challenge',
    tagline: 'Misi Khusus dari Guru',
    description:
      'Mainkan materi pilihan yang diterbitkan guru menggunakan kode akses atau daftar materi kelas yang tersedia.',
    rules: [
      'Soal disusun langsung oleh guru atau AI berbasis materi kelas.',
      'Skor langsung masuk ke Laporan Belajar Guru.',
      'Dapat dimainkan dari materi publik maupun kode khusus kelas.',
    ],
    targetLabel: 'Tuntaskan Materi Guru',
    timerLabel: 'Sesuai Pengaturan Guru',
    rewardXpBonus: 130,
    rewardBadgeId: 'Murid Teladan',
    rewardBadgeName: 'Murid Teladan',
    accentClass: 'from-sky-600 to-blue-700',
  },
];

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildDailyChallengeQuestions(): Question[] {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const seed = Number(today) || 20261201;
  const rng = seededRandom(seed);
  const copy = [...QUESTION_BANK];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, 14);
}

export function buildMixedOrSubjectPool(
  subjectId: SubjectId | 'mixed',
  count = 24
): Question[] {
  const source =
    subjectId === 'mixed'
      ? [...QUESTION_BANK]
      : QUESTION_BANK.filter((q) => q.subjectId === subjectId);
  for (let i = source.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [source[i], source[j]] = [source[j], source[i]];
  }
  return source.slice(0, count);
}

export function computeAttemptXpAndBadges(params: {
  mode: GameMode;
  status: 'berhasil' | 'gagal';
  score: number;
  correctCount: number;
  existingBadges: string[];
  existingXp: number;
}): {
  xpEarned: number;
  newBadges: string[];
  unlockedItems: string[];
  newTitle: string;
} {
  let xpEarned = Math.max(15, Math.round(params.score / 20) + params.correctCount * 8);
  const modeDef = CHALLENGE_MODES.find((c) => c.id === params.mode);
  const badgeSet = new Set(params.existingBadges);
  const newBadges: string[] = [];

  if (params.status === 'berhasil') {
    xpEarned += 60;
    if (!badgeSet.has('Pencetak Gol Pertama')) {
      badgeSet.add('Pencetak Gol Pertama');
      newBadges.push('Pencetak Gol Pertama');
    }
    if (modeDef) {
      xpEarned += modeDef.rewardXpBonus;
      if (!badgeSet.has(modeDef.rewardBadgeName)) {
        badgeSet.add(modeDef.rewardBadgeName);
        newBadges.push(modeDef.rewardBadgeName);
      }
    }
  }

  if (params.score >= 2200 && !badgeSet.has('Penembak Jitu 2200+')) {
    badgeSet.add('Penembak Jitu 2200+');
    newBadges.push('Penembak Jitu 2200+');
  }

  const totalXp = params.existingXp + xpEarned;
  const unlockedItems = ['standard'];
  if (totalXp >= 300) unlockedItems.push('emerald_pro');
  if (totalXp >= 1000) unlockedItems.push('golden_striker');
  if (totalXp >= 2500) unlockedItems.push('legend_crown');

  let newTitle = 'Pemain Akademi';
  if (totalXp >= 2500) newTitle = 'Legenda Stadion';
  else if (totalXp >= 1000) newTitle = 'Striker Juara';
  else if (totalXp >= 300) newTitle = 'Playmaker Andal';

  return {
    xpEarned,
    newBadges,
    unlockedItems,
    newTitle,
  };
}
