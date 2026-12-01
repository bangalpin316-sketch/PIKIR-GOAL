import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  CheckCircle2,
  KeyRound,
  Search,
  User,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SUBJECTS, getSubjectById } from '../data/subjects';
import {
  findMaterialByAccessCode,
  getMaterialQuestions,
  listAccessibleMaterials,
  listUserAttempts,
} from '../services/firestoreService';
import {
  STAGE_TIME_LIMITS,
  type GameMode,
  type LearningMaterial,
  type Question,
  type SubjectId,
  type SubjectInfo,
} from '../types/game';
import { cleanPlayerName } from '../utils/storage';
import { SubjectIcon } from './SubjectIcon';

interface SetupViewProps {
  initialPlayerName: string;
  initialSubjectId: SubjectId | null;
  initialAccessCode?: string;
  recentNames: string[];
  onConfirmStart: (
    playerName: string,
    subject: SubjectInfo,
    options?: {
      mode?: GameMode;
      customQuestions?: Question[];
      material?: LearningMaterial;
    }
  ) => void;
  onBackHome: () => void;
}

export function SetupView({
  initialPlayerName,
  initialSubjectId,
  initialAccessCode = '',
  recentNames,
  onConfirmStart,
  onBackHome,
}: SetupViewProps) {
  const { profile } = useAuth();
  const [nameInput, setNameInput] = useState(
    profile?.displayName || initialPlayerName
  );
  const [selectedSubjectId, setSelectedSubjectId] = useState<SubjectId | null>(
    initialSubjectId
  );
  const [accessCodeInput, setAccessCodeInput] = useState(initialAccessCode);
  const [accessibleMaterials, setAccessibleMaterials] = useState<
    LearningMaterial[]
  >([]);
  const [selectedMaterial, setSelectedMaterial] =
    useState<LearningMaterial | null>(null);
  const [materialQuestions, setMaterialQuestions] = useState<Question[]>([]);
  const [materialLoading, setMaterialLoading] = useState(false);
  const [materialMsg, setMaterialMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);

  useEffect(() => {
    if (profile?.displayName && !nameInput.trim()) {
      setNameInput(profile.displayName);
    }
  }, [profile?.displayName]);

  useEffect(() => {
    if (!profile) return;
    listAccessibleMaterials(profile.className, profile.uid)
      .then((mats) => setAccessibleMaterials(mats))
      .catch(() => {});
  }, [profile?.uid, profile?.className]);

  const validateAndSelectMaterial = async (mat: LearningMaterial) => {
    setMaterialLoading(true);
    setMaterialMsg(null);
    setErrorMsg('');

    try {
      const now = Date.now();
      if (mat.scheduleStart && Date.parse(mat.scheduleStart) > now) {
        setMaterialMsg(
          `Materi "${mat.title}" belum dibuka. Jadwal mulai: ${new Date(
            mat.scheduleStart
          ).toLocaleString('id-ID')}.`
        );
        return;
      }
      if (mat.scheduleEnd && Date.parse(mat.scheduleEnd) < now) {
        setMaterialMsg(
          `Jadwal pengerjaan materi "${mat.title}" telah berakhir.`
        );
        return;
      }

      if (mat.visibility === 'class' && mat.targetClass) {
        if (
          !profile?.className ||
          profile.className.trim().toLowerCase() !==
            mat.targetClass.trim().toLowerCase()
        ) {
          setMaterialMsg(
            `Materi ini khusus untuk kelas ${mat.targetClass}. Pastikan kelas di profil Anda sesuai.`
          );
          return;
        }
      }

      if (
        mat.visibility === 'students' &&
        profile &&
        !mat.allowedStudentIds.includes(profile.uid) &&
        mat.ownerId !== profile.uid
      ) {
        setMaterialMsg(
          'Materi ini hanya dibagikan untuk daftar siswa tertentu.'
        );
        return;
      }

      if (mat.maxAttempts > 0 && profile) {
        const myAttempts = await listUserAttempts(profile.uid);
        const usedCount = myAttempts.filter(
          (a) => a.materialId === mat.id
        ).length;
        if (usedCount >= mat.maxAttempts) {
          setMaterialMsg(
            `Anda telah mencapai batas maksimal ${mat.maxAttempts}x percobaan untuk materi "${mat.title}".`
          );
          return;
        }
      }

      const qs = await getMaterialQuestions(mat.id, true);
      if (qs.length === 0) {
        setMaterialMsg('Materi ini belum memiliki soal yang disetujui guru.');
        return;
      }

      setSelectedMaterial(mat);
      setMaterialQuestions(qs);
      const subj = getSubjectById(mat.subjectId);
      if (subj) setSelectedSubjectId(subj.id);
      setMaterialMsg(
        `Materi aktif: "${mat.title}" oleh ${mat.ownerName} (${qs.length} soal).`
      );
    } catch (err) {
      setMaterialMsg(
        err instanceof Error ? err.message : 'Gagal memuat materi.'
      );
    } finally {
      setMaterialLoading(false);
    }
  };

  useEffect(() => {
    if (initialAccessCode && profile) {
      void handleLookupCode(initialAccessCode);
    }
  }, [initialAccessCode, profile?.uid]);

  const handleLookupCode = async (overrideCode?: string) => {
    const code = (overrideCode ?? accessCodeInput).trim().toUpperCase();
    if (!code) return;
    if (!profile) {
      setMaterialMsg(
        'Silakan masuk dengan akun Google terlebih dahulu untuk membuka materi guru.'
      );
      return;
    }
    setMaterialLoading(true);
    setMaterialMsg(null);
    try {
      const mat = await findMaterialByAccessCode(code);
      if (!mat) {
        setMaterialMsg(
          `Kode materi "${code}" tidak ditemukan atau belum diterbitkan.`
        );
        setMaterialLoading(false);
        return;
      }
      await validateAndSelectMaterial(mat);
    } catch (err) {
      setMaterialMsg(
        err instanceof Error ? err.message : 'Gagal mencari kode materi.'
      );
      setMaterialLoading(false);
    }
  };

  const cleanedName = cleanPlayerName(nameInput);
  const selectedSubject =
    SUBJECTS.find((s) => s.id === selectedSubjectId) || null;

  const handleProceedToConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (cleanedName.length < 2) {
      setErrorMsg(
        'Masukkan nama lengkap siswa terlebih dahulu (minimal 2 karakter).'
      );
      return;
    }
    if (!selectedSubject && !selectedMaterial) {
      setErrorMsg(
        'Pilih satu mata pelajaran atau masukkan kode materi guru sebelum melanjutkan.'
      );
      return;
    }
    setErrorMsg('');
    setIsConfirming(true);
  };

  if (isConfirming && (selectedSubject || selectedMaterial)) {
    const effectiveSubject: SubjectInfo = selectedMaterial
      ? getSubjectById(selectedMaterial.subjectId) || {
          ...SUBJECTS[0],
          name: selectedMaterial.subjectName,
        }
      : selectedSubject!;

    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 shadow-sm space-y-8">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-emerald-700">
              Konfirmasi Sebelum Kick-Off
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
              Pastikan Data Pemain Sudah Benar
            </h1>
            <p className="text-sm sm:text-base text-slate-600">
              Seluruh skor, riwayat percobaan, dan peringkat leaderboard akan dicatat menggunakan identitas di bawah ini.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-5">
            <div>
              <div className="text-xs font-medium text-slate-500">
                Nama Lengkap Siswa
              </div>
              <div className="font-display text-xl font-bold text-slate-900 mt-1 break-words">
                {cleanedName}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-500">
                {selectedMaterial ? 'Materi Guru Dipilih' : 'Mata Pelajaran Dipilih'}
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: effectiveSubject.accentHex }}
                >
                  <SubjectIcon
                    iconKey={effectiveSubject.iconKey}
                    className="w-4 h-4"
                  />
                </span>
                <span className="font-display text-lg font-bold text-slate-900">
                  {selectedMaterial
                    ? selectedMaterial.title
                    : effectiveSubject.name}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>Kesiapan Pertandingan</span>
            </div>
            <ul className="text-sm text-emerald-900 space-y-1 pl-6 list-disc">
              <li>
                Operan 1 dimulai dengan waktu{' '}
                <strong>{STAGE_TIME_LIMITS[0]} detik</strong> dan terus berkurang hingga{' '}
                <strong>{STAGE_TIME_LIMITS[8]} detik</strong> pada Operan 9.
              </li>
              <li>
                Tahap 10 memberi waktu <strong>60 detik</strong> untuk menyelesaikan{' '}
                <strong>5 pertanyaan beruntun</strong>.
              </li>
              {selectedMaterial ? (
                <li>
                  Soal berasal dari materi guru{' '}
                  <strong>{selectedMaterial.ownerName}</strong> ({materialQuestions.length}{' '}
                  soal). Skor akan otomatis tercatat di laporan belajar guru.
                </li>
              ) : (
                <li>
                  Semua pertanyaan 100% berasal dari mata pelajaran{' '}
                  <strong>{effectiveSubject.name}</strong> dan tidak berulang.
                </li>
              )}
            </ul>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsConfirming(false)}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Ubah Pilihan</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onConfirmStart(cleanedName, effectiveSubject, {
                  mode: selectedMaterial ? 'material' : 'classic',
                  customQuestions: selectedMaterial
                    ? materialQuestions
                    : undefined,
                  material: selectedMaterial || undefined,
                })
              }
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 text-base font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer"
            >
              <span>Konfirmasi & Mulai Pertandingan</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <form onSubmit={handleProceedToConfirm} className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 mb-3 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Beranda</span>
            </button>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
              Persiapan Pertandingan
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mt-1">
              Lengkapi identitas siswa dan pilih mata pelajaran atau masukkan kode materi dari guru.
            </p>
          </div>
        </div>

        {/* Section A: Player Identity */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center text-sm font-bold">
              1
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Identitas Pemain (Nama Lengkap Siswa)
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Digunakan untuk mencatat skor, riwayat permainan, dan peringkat leaderboard.
              </p>
            </div>
          </div>

          <div className="max-w-xl space-y-3">
            <label
              htmlFor="player-name-input"
              className="block text-sm font-semibold text-slate-800"
            >
              Nama Lengkap Siswa <span className="text-red-600">*</span>
            </label>
            <div className="relative">
              <User className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="player-name-input"
                type="text"
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                maxLength={50}
                placeholder="Contoh: Andi Pratama"
                className="w-full pl-11 pr-4 py-3 text-base bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            {recentNames.length > 0 && !profile && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-500">
                  Pilih cepat nama siswa sebelumnya:
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        setNameInput(name);
                        if (errorMsg) setErrorMsg('');
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        cleanPlayerName(nameInput).toLowerCase() ===
                        name.toLowerCase()
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Section B: Teacher Shared Material Code */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Materi dari Guru (Opsional)
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  Masukkan kode akses materi yang dibagikan guru atau pilih dari daftar materi yang tersedia.
                </p>
              </div>
            </div>
            {selectedMaterial && (
              <button
                type="button"
                onClick={() => {
                  setSelectedMaterial(null);
                  setMaterialQuestions([]);
                  setMaterialMsg(null);
                }}
                className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
              >
                Batalkan Materi Guru
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 max-w-xl">
            <input
              type="text"
              value={accessCodeInput}
              onChange={(e) =>
                setAccessCodeInput(
                  e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                )
              }
              placeholder="Masukkan Kode Materi (Contoh: PG4K92)"
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 font-mono text-sm uppercase tracking-wider"
            />
            <button
              type="button"
              disabled={materialLoading}
              onClick={() => void handleLookupCode()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold cursor-pointer"
            >
              <Search className="w-4 h-4" />
              {materialLoading ? 'Mencari...' : 'Buka Kode'}
            </button>
          </div>

          {materialMsg && (
            <div
              className={`rounded-xl px-4 py-3 text-xs font-semibold ${
                selectedMaterial
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border border-amber-200 text-amber-900'
              }`}
            >
              {materialMsg}
            </div>
          )}

          {accessibleMaterials.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-xs font-bold uppercase text-slate-500">
                Materi Terbuka untuk Anda ({accessibleMaterials.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {accessibleMaterials.slice(0, 6).map((mat) => {
                  const isActive = selectedMaterial?.id === mat.id;
                  return (
                    <button
                      key={mat.id}
                      type="button"
                      onClick={() => void validateAndSelectMaterial(mat)}
                      className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-sky-50 border-sky-600'
                          : 'bg-slate-50 border-slate-200 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold text-sky-700">
                        <span>{mat.subjectName}</span>
                        <span className="font-mono">{mat.accessCode}</span>
                      </div>
                      <div className="font-display text-sm font-bold text-slate-900 mt-0.5 line-clamp-1">
                        {mat.title}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                        <BookOpenCheck className="w-3.5 h-3.5" />
                        <span>
                          Guru: {mat.ownerName} · {mat.questionCount} soal
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Section C: 11 Subject Cards */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center text-sm font-bold">
                2
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Pilih Mata Pelajaran (11 Pilihan)
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  Termasuk mata pelajaran baru Sejarah Sepak Bola. Soal tidak akan tercampur dengan mapel lain.
                </p>
              </div>
            </div>
            {selectedSubject && !selectedMaterial && (
              <div className="text-sm font-semibold text-emerald-700">
                Terpilih: {selectedSubject.name}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {SUBJECTS.map((subject, idx) => {
              const isSelected =
                !selectedMaterial && selectedSubjectId === subject.id;
              return (
                <button
                  key={subject.id}
                  type="button"
                  onClick={() => {
                    setSelectedMaterial(null);
                    setMaterialQuestions([]);
                    setMaterialMsg(null);
                    setSelectedSubjectId(subject.id);
                    if (errorMsg) setErrorMsg('');
                  }}
                  aria-pressed={isSelected}
                  className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer flex flex-col justify-between min-h-[140px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                    isSelected
                      ? 'bg-emerald-50/70 border-emerald-600 shadow-sm'
                      : 'bg-slate-50/60 border-slate-200 hover:border-slate-300 hover:bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: subject.accentHex }}
                    >
                      <SubjectIcon
                        iconKey={subject.iconKey}
                        className="w-5 h-5"
                      />
                    </div>
                    {isSelected ? (
                      <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span className="text-xs font-mono font-semibold text-slate-400">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    )}
                  </div>

                  <div className="mt-3 space-y-1">
                    <h3 className="font-display text-sm font-bold text-slate-900 leading-snug">
                      {subject.name}
                    </h3>
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {subject.focus}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Error & Continue Footer */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-sm">
            {errorMsg ? (
              <span className="font-semibold text-red-600">{errorMsg}</span>
            ) : cleanedName && (selectedMaterial || selectedSubject) ? (
              <span className="text-slate-700">
                Pemain <strong>{cleanedName}</strong> ·{' '}
                {selectedMaterial ? (
                  <>
                    Materi <strong>{selectedMaterial.title}</strong>
                  </>
                ) : (
                  <>
                    Mata Pelajaran <strong>{selectedSubject?.name}</strong>
                  </>
                )}
              </span>
            ) : (
              <span className="text-slate-500">
                Isi nama siswa dan pilih 1 mata pelajaran atau materi guru untuk melanjutkan.
              </span>
            )}
          </div>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm sm:text-base font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Lanjut ke Konfirmasi</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </form>
    </main>
  );
}
