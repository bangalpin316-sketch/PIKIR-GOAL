import { useEffect, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookMarked,
  Check,
  CheckCircle2,
  Copy,
  FileUp,
  FolderOpen,
  Lock,
  Plus,
  Save,
  Share2,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserPlus,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SUBJECTS, getSubjectById } from '../data/subjects';
import {
  deleteLearningMaterial,
  getMaterialQuestions,
  listAllStudentsAndUsers,
  listChatReports,
  listMutedUserIds,
  listTeacherMaterials,
  listTeacherQuestionBank,
  muteUserInChat,
  promoteUserToTeacher,
  resolveChatReport,
  saveLearningMaterialWithQuestions,
  softDeleteChatMessage,
  unmuteUserInChat,
} from '../services/firestoreService';
import type {
  ChatReportRecord,
  Difficulty,
  LearningMaterial,
  MaterialSourceType,
  MaterialVisibility,
  Question,
  UserProfile,
} from '../types/game';
import { StudentReportView } from './StudentReportView';

interface EditableQuestion {
  id?: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  difficulty: Difficulty;
  explanation: string;
  approved: boolean;
}

function generateAccessCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'PG';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function TeacherDashboardView() {
  const { profile, isTeacher, isAdmin, getIdToken, signInWithGoogle } =
    useAuth();

  const [activeTab, setActiveTab] = useState<
    'builder' | 'materials' | 'bank' | 'reports' | 'moderation' | 'roles'
  >('builder');

  // Material Builder State
  const [editingMaterialId, setEditingMaterialId] = useState<string | undefined>(
    undefined
  );
  const [subjectId, setSubjectId] = useState<string>('ppkn');
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [sourceType, setSourceType] = useState<MaterialSourceType>('text');
  const [materialText, setMaterialText] = useState<string>('');
  const [difficulty, setDifficulty] = useState<Difficulty>('sedang');
  const [questionCount, setQuestionCount] = useState<number>(6);
  const [questions, setQuestions] = useState<EditableQuestion[]>([]);

  // Share Settings
  const [accessCode, setAccessCode] = useState<string>(() =>
    generateAccessCode()
  );
  const [visibility, setVisibility] = useState<MaterialVisibility>('public');
  const [targetClass, setTargetClass] = useState<string>('');
  const [allowedStudentIds, setAllowedStudentIds] = useState<string[]>([]);
  const [scheduleStart, setScheduleStart] = useState<string>('');
  const [scheduleEnd, setScheduleEnd] = useState<string>('');
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number>(0);
  const [maxAttempts, setMaxAttempts] = useState<number>(0);
  const [published, setPublished] = useState<boolean>(true);

  // Status & Lists
  const [extracting, setExtracting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiWarning, setAiWarning] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [myMaterials, setMyMaterials] = useState<LearningMaterial[]>([]);
  const [questionBank, setQuestionBank] = useState<Question[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [chatReports, setChatReports] = useState<ChatReportRecord[]>([]);
  const [mutedIds, setMutedIds] = useState<string[]>([]);

  const loadTeacherData = async () => {
    if (!profile) return;
    try {
      const [mats, bank, users, reps, muted] = await Promise.all([
        listTeacherMaterials(profile.uid),
        listTeacherQuestionBank(profile.uid),
        listAllStudentsAndUsers(),
        listChatReports(),
        listMutedUserIds(),
      ]);
      setMyMaterials(mats);
      setQuestionBank(bank);
      setAllUsers(users);
      setChatReports(reps);
      setMutedIds(muted);
    } catch {
      // Ignore transient load issue
    }
  };

  useEffect(() => {
    if (profile && isTeacher) {
      void loadTeacherData();
    }
  }, [profile?.uid, isTeacher]);

  if (!profile) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <Lock className="w-10 h-10 text-emerald-700 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Panel Guru PIKIRGOAL
          </h1>
          <p className="text-sm text-slate-600">
            Silakan masuk dengan akun Google guru yang terotorisasi untuk membuat materi, menghasilkan kuis AI, dan memantau laporan belajar siswa.
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
          >
            Masuk dengan Google
          </button>
        </div>
      </main>
    );
  }

  if (!isTeacher) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="font-display text-xl font-bold text-slate-900">
            Akses Khusus Akun Guru
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Akun Anda saat ini terdaftar sebagai siswa. Minta admin sekolah untuk mengaktifkan peran guru pada akun Anda jika Anda seorang pengajar.
          </p>
        </div>
      </main>
    );
  }

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    setAiWarning(null);
    setStatusMessage(null);

    try {
      const token = await getIdToken();
      if (!token) throw new Error('Token sesi tidak tersedia.');

      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/materials/extract', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const data = (await res.json()) as {
        text?: string;
        sourceType?: MaterialSourceType;
        warning?: string | null;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengekstrak dokumen.');
      }

      setMaterialText(data.text || '');
      setSourceType(data.sourceType || 'text');
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, ''));
      }
      if (data.warning) {
        setAiWarning(data.warning);
      } else {
        setStatusMessage({
          type: 'ok',
          text: `Berhasil mengekstrak teks dari ${file.name}. Sekarang Anda bisa menghasilkan soal dengan AI.`,
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membaca file.',
      });
    } finally {
      setExtracting(false);
    }
  };

  const handleGenerateAiQuestions = async () => {
    setGenerating(true);
    setAiWarning(null);
    setStatusMessage(null);

    try {
      const token = await getIdToken();
      if (!token) throw new Error('Token sesi tidak tersedia.');

      const subjectName = getSubjectById(subjectId)?.name || 'Pengetahuan Umum';
      const res = await fetch('/api/ai/generate-quiz', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          materialText,
          subjectName,
          title: title || 'Materi Pembelajaran',
          difficulty,
          questionCount,
        }),
      });

      const data = (await res.json()) as {
        sufficient?: boolean;
        feedback?: string;
        questions?: EditableQuestion[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || 'Gagal menghasilkan soal AI.');
      }

      if (!data.sufficient) {
        setAiWarning(
          data.feedback ||
            'Materi kurang jelas atau belum mencukupi untuk membuat soal yang akurat.'
        );
        return;
      }

      const generated = (data.questions || []).map((q) => ({
        ...q,
        approved: false, // Teacher explicitly reviews & approves!
      }));

      setQuestions(generated);
      setStatusMessage({
        type: 'ok',
        text:
          data.feedback ||
          `AI menyusun ${generated.length} soal. Periksa, edit bila perlu, lalu centang Setujui.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat memanggil AI.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleAddBlankQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      {
        prompt: '',
        options: ['', '', '', ''],
        correctIndex: 0,
        difficulty,
        explanation: '',
        approved: true,
      },
    ]);
  };

  const handleSaveMaterial = async () => {
    if (title.trim().length < 2) {
      setStatusMessage({ type: 'err', text: 'Judul materi wajib diisi.' });
      return;
    }
    const validQuestions = questions.filter(
      (q) =>
        q.prompt.trim().length >= 5 &&
        q.options.every((o) => o.trim().length > 0) &&
        q.explanation.trim().length > 0
    );
    if (validQuestions.length === 0) {
      setStatusMessage({
        type: 'err',
        text: 'Tambahkan minimal 1 pertanyaan lengkap beserta 4 pilihan dan penjelasan sebelum menyimpan.',
      });
      return;
    }

    setSaving(true);
    setStatusMessage(null);
    try {
      const subjectName = getSubjectById(subjectId)?.name || 'Pengetahuan Umum';
      const saved = await saveLearningMaterialWithQuestions({
        materialId: editingMaterialId,
        ownerId: profile.uid,
        ownerName: profile.displayName,
        subjectId,
        subjectName,
        title: title.trim(),
        description: description.trim(),
        sourceType,
        summaryText: materialText,
        accessCode,
        visibility,
        targetClass,
        allowedStudentIds,
        scheduleStart,
        scheduleEnd,
        timeLimitMinutes,
        maxAttempts,
        published,
        questions: validQuestions,
      });

      setEditingMaterialId(saved.id);
      setStatusMessage({
        type: 'ok',
        text: `Materi "${saved.title}" berhasil disimpan! Kode akses: ${saved.accessCode}`,
      });
      await loadTeacherData();
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan materi.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleEditExistingMaterial = async (mat: LearningMaterial) => {
    setEditingMaterialId(mat.id);
    setSubjectId(mat.subjectId);
    setTitle(mat.title);
    setDescription(mat.description);
    setSourceType(mat.sourceType);
    setMaterialText(mat.summaryText);
    setAccessCode(mat.accessCode);
    setVisibility(mat.visibility);
    setTargetClass(mat.targetClass);
    setAllowedStudentIds(mat.allowedStudentIds);
    setScheduleStart(mat.scheduleStart);
    setScheduleEnd(mat.scheduleEnd);
    setTimeLimitMinutes(mat.timeLimitMinutes);
    setMaxAttempts(mat.maxAttempts);
    setPublished(mat.published);
    try {
      const qs = await getMaterialQuestions(mat.id, false);
      setQuestions(
        qs.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          options: q.options,
          correctIndex: q.correctIndex,
          difficulty: q.difficulty,
          explanation: q.explanation,
          approved: q.approved,
        }))
      );
    } catch {
      setQuestions([]);
    }
    setActiveTab('builder');
  };

  const handleResetBuilder = () => {
    setEditingMaterialId(undefined);
    setTitle('');
    setDescription('');
    setMaterialText('');
    setQuestions([]);
    setAccessCode(generateAccessCode());
    setVisibility('public');
    setTargetClass('');
    setAllowedStudentIds([]);
    setScheduleStart('');
    setScheduleEnd('');
    setTimeLimitMinutes(0);
    setMaxAttempts(0);
    setPublished(true);
    setAiWarning(null);
    setStatusMessage(null);
  };

  const copyShareLink = (code: string) => {
    const url = `${window.location.origin}/?code=${code}`;
    void navigator.clipboard.writeText(url);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const studentUsers = allUsers.filter((u) => u.role === 'student');

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <section className="bg-slate-900 text-white rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
            <Sparkles className="w-4 h-4" />
            <span>Dashboard Guru PIKIRGOAL</span>
            <span>·</span>
            <span>{profile.displayName}</span>
          </div>
          <h1 className="font-display text-2xl font-extrabold">
            Kelola Materi, Generator Kuis AI & Laporan Siswa
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              handleResetBuilder();
              setActiveTab('builder');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Materi Baru
          </button>
        </div>
      </section>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'builder' as const, label: 'Buat Materi & AI Kuis', icon: Wand2 },
          {
            id: 'materials' as const,
            label: `Materi Saya (${myMaterials.length})`,
            icon: FolderOpen,
          },
          {
            id: 'bank' as const,
            label: `Bank Soal (${questionBank.length})`,
            icon: BookMarked,
          },
          { id: 'reports' as const, label: 'Laporan Belajar Siswa', icon: BarChart3 },
          {
            id: 'moderation' as const,
            label: `Moderasi Chat (${chatReports.filter((r) => r.status === 'open').length})`,
            icon: ShieldAlert,
          },
          ...(isAdmin
            ? [{ id: 'roles' as const, label: 'Kelola Akun Guru', icon: UserPlus }]
            : []),
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: BUILDER & AI GENERATOR */}
      {activeTab === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Material Content & Upload */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900">
                1. Sumber Materi Pembelajaran
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Mata Pelajaran
                  </label>
                  <select
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {SUBJECTS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Judul Materi
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: Proklamasi Kemerdekaan 1945"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                  Deskripsi Singkat
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ringkasan kompetensi atau instruksi untuk siswa"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              {/* Upload PDF / DOCX / PPTX */}
              <div className="border-2 border-dashed border-slate-300 rounded-xl p-4 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    Unggah Dokumen Materi (PDF, DOCX, PPTX)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Teks akan diekstrak otomatis agar dapat diubah menjadi soal oleh AI.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer shrink-0">
                  <FileUp className="w-4 h-4" />
                  {extracting ? 'Mengekstrak...' : 'Pilih File'}
                  <input
                    type="file"
                    accept=".pdf,.docx,.pptx,.txt"
                    onChange={handleFileUpload}
                    disabled={extracting}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold uppercase text-slate-600">
                    Isi Teks Materi
                  </label>
                  <span className="text-[11px] font-mono text-slate-400">
                    {materialText.length} karakter
                  </span>
                </div>
                <textarea
                  rows={8}
                  value={materialText}
                  onChange={(e) => {
                    setMaterialText(e.target.value);
                    if (!editingMaterialId) setSourceType('text');
                  }}
                  placeholder="Tempelkan teks materi pelajaran di sini atau unggah file PDF/DOCX/PPTX di atas..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm leading-relaxed"
                />
              </div>

              {/* AI Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 items-end">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Tingkat Kesulitan
                  </label>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="mudah">Mudah</option>
                    <option value="sedang">Sedang</option>
                    <option value="sulit">Sulit</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Jumlah Soal AI
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={questionCount}
                    onChange={(e) =>
                      setQuestionCount(
                        Math.max(1, Math.min(20, Number(e.target.value) || 5))
                      )
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <button
                  type="button"
                  disabled={generating}
                  onClick={handleGenerateAiQuestions}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                >
                  <Wand2 className="w-4 h-4" />
                  {generating ? 'Menganalisis...' : 'Buat Soal AI'}
                </button>
              </div>

              {aiWarning && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 flex items-start gap-3 text-xs text-amber-950">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                  <div>
                    <p className="font-bold">Materi Perlu Dilengkapi</p>
                    <p className="mt-0.5">{aiWarning}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Question Review & Approval List */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    2. Pemeriksaan & Persetujuan Soal ({questions.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Periksa akurasi, edit opsi bila perlu, dan setujui agar masuk ke Bank Soal.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {questions.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setQuestions((prev) =>
                          prev.map((q) => ({ ...q, approved: true }))
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold cursor-pointer"
                    >
                      Setujui Semua
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleAddBlankQuestion}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Manual
                  </button>
                </div>
              </div>

              {questions.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-xl border border-slate-200">
                  Belum ada soal. Klik &quot;Buat Soal AI&quot; setelah mengisi materi atau klik &quot;Tambah Manual&quot;.
                </p>
              ) : (
                <div className="space-y-4">
                  {questions.map((q, qIdx) => (
                    <div
                      key={qIdx}
                      className={`rounded-xl border p-4 space-y-3 ${
                        q.approved
                          ? 'border-emerald-300 bg-emerald-50/30'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-700">
                          Soal #{qIdx + 1} · {q.difficulty}
                        </span>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={q.approved}
                              onChange={(e) =>
                                setQuestions((prev) =>
                                  prev.map((item, idx) =>
                                    idx === qIdx
                                      ? { ...item, approved: e.target.checked }
                                      : item
                                  )
                                )
                              }
                            />
                            Disetujui
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setQuestions((prev) =>
                                prev.filter((_, idx) => idx !== qIdx)
                              )
                            }
                            className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            title="Hapus soal"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={q.prompt}
                        onChange={(e) =>
                          setQuestions((prev) =>
                            prev.map((item, idx) =>
                              idx === qIdx
                                ? { ...item, prompt: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="Tulis pertanyaan..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name={`correct-${qIdx}`}
                              checked={q.correctIndex === optIdx}
                              onChange={() =>
                                setQuestions((prev) =>
                                  prev.map((item, idx) =>
                                    idx === qIdx
                                      ? {
                                          ...item,
                                          correctIndex: optIdx as 0 | 1 | 2 | 3,
                                        }
                                      : item
                                  )
                                )
                              }
                            />
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) =>
                                setQuestions((prev) =>
                                  prev.map((item, idx) => {
                                    if (idx !== qIdx) return item;
                                    const nextOpts = [...item.options] as [
                                      string,
                                      string,
                                      string,
                                      string,
                                    ];
                                    nextOpts[optIdx] = e.target.value;
                                    return { ...item, options: nextOpts };
                                  })
                                )
                              }
                              placeholder={`Pilihan ${String.fromCharCode(65 + optIdx)}`}
                              className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${
                                q.correctIndex === optIdx
                                  ? 'border-emerald-500 bg-emerald-50 font-semibold'
                                  : 'border-slate-300'
                              }`}
                            />
                          </div>
                        ))}
                      </div>

                      <input
                        type="text"
                        value={q.explanation}
                        onChange={(e) =>
                          setQuestions((prev) =>
                            prev.map((item, idx) =>
                              idx === qIdx
                                ? { ...item, explanation: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="Penjelasan jawaban berdasarkan materi..."
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Share Settings & Publish */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Share2 className="w-4 h-4 text-emerald-600" />
                3. Pengaturan Berbagi & Akses Siswa
              </h2>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                  Kode Akses Unik
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={accessCode}
                    onChange={(e) =>
                      setAccessCode(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                      )
                    }
                    maxLength={12}
                    className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 font-mono text-sm font-bold tracking-wider"
                  />
                  <button
                    type="button"
                    onClick={() => copyShareLink(accessCode)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                  >
                    {copiedCode === accessCode ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    Salin Tautan
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                  Visibilitas Materi
                </label>
                <select
                  value={visibility}
                  onChange={(e) =>
                    setVisibility(e.target.value as MaterialVisibility)
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="public">Publik untuk Semua Siswa</option>
                  <option value="class">Khusus Kelas Tertentu</option>
                  <option value="students">Khusus Siswa Tertentu</option>
                </select>
              </div>

              {visibility === 'class' && (
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Nama Kelas Target
                  </label>
                  <input
                    type="text"
                    value={targetClass}
                    onChange={(e) => setTargetClass(e.target.value)}
                    placeholder="Contoh: 8A atau X-IPA-1"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              )}

              {visibility === 'students' && (
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
                    Pilih Siswa yang Diizinkan ({allowedStudentIds.length})
                  </label>
                  <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1">
                    {studentUsers.length === 0 ? (
                      <p className="text-xs text-slate-500 p-2">
                        Belum ada siswa terdaftar.
                      </p>
                    ) : (
                      studentUsers.map((stu) => {
                        const checked = allowedStudentIds.includes(stu.uid);
                        return (
                          <label
                            key={stu.uid}
                            className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 text-xs cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setAllowedStudentIds((prev) => [
                                    ...prev,
                                    stu.uid,
                                  ]);
                                } else {
                                  setAllowedStudentIds((prev) =>
                                    prev.filter((id) => id !== stu.uid)
                                  );
                                }
                              }}
                            />
                            <span className="font-semibold text-slate-800">
                              {stu.displayName}
                            </span>
                            <span className="text-slate-500">
                              {stu.className ? `(${stu.className})` : ''}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Jadwal Mulai
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduleStart}
                    onChange={(e) => setScheduleStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Jadwal Berakhir
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduleEnd}
                    onChange={(e) => setScheduleEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Batas Waktu (Menit, 0 = standar)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={timeLimitMinutes}
                    onChange={(e) =>
                      setTimeLimitMinutes(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Maks Percobaan (0 = bebas)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={maxAttempts}
                    onChange={(e) =>
                      setMaxAttempts(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                />
                <span className="text-xs font-bold text-slate-800">
                  Terbitkan sekarang agar dapat diakses siswa
                </span>
              </label>

              {statusMessage && (
                <div
                  className={`rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 ${
                    statusMessage.type === 'ok'
                      ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border border-red-200 text-red-700'
                  }`}
                >
                  {statusMessage.type === 'ok' && (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{statusMessage.text}</span>
                </div>
              )}

              <button
                type="button"
                disabled={saving}
                onClick={handleSaveMaterial}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Menyimpan ke Cloud...' : 'Simpan & Bagikan Materi'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MATERIALS LIST */}
      {activeTab === 'materials' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {myMaterials.length === 0 ? (
            <div className="md:col-span-2 bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              Anda belum menyimpan materi pembelajaran. Buat materi pertama di tab &quot;Buat Materi & AI Kuis&quot;.
            </div>
          ) : (
            myMaterials.map((mat) => (
              <div
                key={mat.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-emerald-700">
                      {mat.subjectName} · {mat.published ? 'Terbit' : 'Draf'}
                    </p>
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      {mat.title}
                    </h3>
                  </div>
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800">
                    {mat.accessCode}
                  </span>
                </div>

                <p className="text-xs text-slate-600 line-clamp-2">
                  {mat.description || 'Tanpa deskripsi tambahan.'}
                </p>

                <div className="text-[11px] text-slate-500 flex flex-wrap gap-2">
                  <span>{mat.questionCount} soal</span>
                  <span>·</span>
                  <span>Akses: {mat.visibility}</span>
                  {mat.targetClass && <span>({mat.targetClass})</span>}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => void handleEditExistingMaterial(mat)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                  >
                    Edit & Kelola Soal
                  </button>
                  <button
                    type="button"
                    onClick={() => copyShareLink(mat.accessCode)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedCode === mat.accessCode ? 'Tersalin!' : 'Salin Link'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteLearningMaterial(mat.id);
                      await loadTeacherData();
                    }}
                    className="ml-auto px-2.5 py-1.5 rounded-lg text-red-600 hover:bg-red-50 text-xs font-bold cursor-pointer"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: QUESTION BANK */}
      {activeTab === 'bank' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Bank Soal yang Disetujui ({questionBank.length})
          </h2>
          {questionBank.length === 0 ? (
            <p className="text-sm text-slate-500">
              Belum ada soal yang disetujui di Bank Soal Anda.
            </p>
          ) : (
            <div className="space-y-3">
              {questionBank.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5"
                >
                  <div className="text-[11px] font-bold uppercase text-emerald-700">
                    #{idx + 1} · {getSubjectById(q.subjectId)?.name || q.subjectId} ·{' '}
                    {q.difficulty}
                  </div>
                  <p className="text-sm font-bold text-slate-900">{q.prompt}</p>
                  <p className="text-xs text-emerald-800 font-semibold">
                    Kunci: {q.options[q.correctIndex]}
                  </p>
                  <p className="text-xs text-slate-600">{q.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: STUDENT LEARNING REPORT */}
      {activeTab === 'reports' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <StudentReportView />
        </div>
      )}

      {/* TAB 5: CHAT MODERATION */}
      {activeTab === 'moderation' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Laporan & Moderasi Chat Siswa
          </h2>
          {chatReports.length === 0 ? (
            <p className="text-sm text-slate-500">
              Tidak ada laporan pelanggaran chat saat ini.
            </p>
          ) : (
            <div className="space-y-3">
              {chatReports.map((rep) => {
                const isMuted = mutedIds.includes(rep.reportedUserId);
                return (
                  <div
                    key={rep.id}
                    className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-slate-900">
                        Alasan: {rep.reason}{' '}
                        <span
                          className={
                            rep.status === 'open'
                              ? 'text-red-600'
                              : 'text-emerald-700'
                          }
                        >
                          ({rep.status})
                        </span>
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">
                        ID Pesan: {rep.messageId} · Pelaku: {rep.reportedUserId}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await softDeleteChatMessage(rep.messageId);
                          await resolveChatReport(rep.id);
                          await loadTeacherData();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Hapus Pesan
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (isMuted) {
                            await unmuteUserInChat(rep.reportedUserId);
                          } else {
                            await muteUserInChat(
                              rep.reportedUserId,
                              profile.uid,
                              rep.reason
                            );
                          }
                          await loadTeacherData();
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-800 cursor-pointer"
                      >
                        {isMuted ? 'Buka Mute' : 'Mute Pengguna'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: ADMIN ROLE MANAGEMENT */}
      {activeTab === 'roles' && isAdmin && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Kelola Peran Guru (Khusus Admin)
          </h2>
          <p className="text-xs text-slate-600">
            Aktifkan akses guru untuk rekan pengajar yang telah masuk ke PIKIRGOAL.
          </p>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {allUsers.map((u) => (
              <div
                key={u.uid}
                className="p-3.5 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {u.displayName}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      @{u.username}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Peran: <span className="font-semibold">{u.role}</span> · Kelas:{' '}
                    {u.className || '-'}
                  </p>
                </div>
                {u.role === 'teacher' ? (
                  <span className="text-xs font-bold text-emerald-700">
                    Guru Aktif
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      await promoteUserToTeacher(u.uid, u.displayName);
                      await loadTeacherData();
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                  >
                    Jadikan Guru
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
