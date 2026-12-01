import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Award,
  Camera,
  CheckCircle2,
  LogIn,
  Palette,
  Save,
  Shield,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { updateUserProfile } from '../services/firestoreService';
import type {
  AvatarConfig,
  AvatarModelType,
  HairStyleType,
  JerseyStyleType,
  ProfileFrameType,
} from '../types/game';
import { AvatarPreview3D } from './AvatarPreview3D';

const TEAM_COLORS = [
  { label: 'Zamrud', hex: '#059669' },
  { label: 'Biru Langit', hex: '#2563EB' },
  { label: 'Merah Garuda', hex: '#DC2626' },
  { label: 'Ungu Royal', hex: '#7C3AED' },
  { label: 'Oranye Api', hex: '#EA580C' },
  { label: 'Hitam Elegan', hex: '#0F172A' },
];

const CLEAT_COLORS = [
  { label: 'Emas', hex: '#F59E0B' },
  { label: 'Putih', hex: '#F8FAFC' },
  { label: 'Cyan', hex: '#06B6D4' },
  { label: 'Merah Muda', hex: '#EC4899' },
  { label: 'Lime', hex: '#84CC16' },
];

const HAIR_STYLES: Array<{ id: HairStyleType; label: string }> = [
  { id: 'spiky', label: 'Spiky Striker' },
  { id: 'swept', label: 'Swept Playmaker' },
  { id: 'fade', label: 'Modern Fade' },
  { id: 'ponytail', label: 'Ponytail' },
  { id: 'bob', label: 'Classic Bob' },
];

const JERSEY_STYLES: Array<{ id: JerseyStyleType; label: string }> = [
  { id: 'classic', label: 'Klasik Tengah' },
  { id: 'stripes', label: 'Garis Vertikal' },
  { id: 'sash', label: 'Selempang Diagonal' },
  { id: 'halves', label: 'Dua Warna' },
];

const PROFILE_FRAMES: Array<{
  id: ProfileFrameType;
  label: string;
  minXp: number;
  ringClass: string;
}> = [
  {
    id: 'standard',
    label: 'Standar Akademi',
    minXp: 0,
    ringClass: 'ring-2 ring-slate-300',
  },
  {
    id: 'emerald_pro',
    label: 'Emerald Pro (300 XP)',
    minXp: 300,
    ringClass: 'ring-4 ring-emerald-500',
  },
  {
    id: 'golden_striker',
    label: 'Golden Striker (1.000 XP)',
    minXp: 1000,
    ringClass: 'ring-4 ring-amber-400',
  },
  {
    id: 'legend_crown',
    label: 'Legend Crown (2.500 XP)',
    minXp: 2500,
    ringClass: 'ring-4 ring-violet-500',
  },
];

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak didukung.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => reject(new Error('File gambar tidak valid.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
    reader.readAsDataURL(file);
  });
}

export function ProfileView() {
  const { profile, signInWithGoogle, setProfileState } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [className, setClassName] = useState(profile?.className || '');
  const [photoDataUrl, setPhotoDataUrl] = useState(profile?.photoDataUrl || '');
  const [avatar, setAvatar] = useState<AvatarConfig>({
    avatarModel: profile?.avatarModel || 'male',
    hairStyle: profile?.hairStyle || 'spiky',
    jerseyStyle: profile?.jerseyStyle || 'classic',
    jerseyNumber: profile?.jerseyNumber || 10,
    teamColor: profile?.teamColor || '#059669',
    cleatColor: profile?.cleatColor || '#F59E0B',
    profileFrame: profile?.profileFrame || 'standard',
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  if (!profile) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <User className="w-7 h-7" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Profil Pemain & Kustomisasi Avatar 3D
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Masuk dengan akun Google untuk menyimpan foto profil, nomor punggung, warna jersey, model avatar 3D, serta lencana XP Anda secara online.
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            Masuk dengan Google
          </button>
        </div>
      </main>
    );
  }

  const level = Math.floor(profile.xp / 250) + 1;
  const levelProgress = Math.round(((profile.xp % 250) / 250) * 100);
  const activeFrame =
    PROFILE_FRAMES.find((f) => f.id === avatar.profileFrame) ||
    PROFILE_FRAMES[0];

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setPhotoDataUrl(dataUrl);
      setFeedback(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memproses foto.',
      });
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await updateUserProfile(profile.uid, {
        displayName,
        username,
        className,
        photoDataUrl: photoDataUrl || undefined,
        ...avatar,
      });
      setProfileState(updated);
      setFeedback({
        type: 'ok',
        text: 'Profil dan avatar 3D berhasil disimpan dan langsung aktif di lapangan!',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan profil.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header Summary */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="relative">
            {photoDataUrl ? (
              <img
                src={photoDataUrl}
                alt={profile.displayName}
                className={`w-20 h-20 rounded-2xl object-cover ${activeFrame.ringClass}`}
              />
            ) : (
              <div
                className={`w-20 h-20 rounded-2xl bg-emerald-100 text-emerald-800 font-display text-2xl font-extrabold flex items-center justify-center ${activeFrame.ringClass}`}
              >
                {profile.displayName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center shadow-md cursor-pointer"
              title="Unggah Foto Profil"
            >
              <Camera className="w-4 h-4" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
            />
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-extrabold text-slate-900">
                {profile.displayName}
              </h1>
              <span className="text-xs font-semibold text-slate-500">
                @{profile.username}
              </span>
            </div>
            <p className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
              <span className="font-bold text-emerald-700">{profile.title}</span>
              <span>·</span>
              <span>{profile.role === 'teacher' ? 'Akun Guru' : 'Akun Siswa'}</span>
              {profile.className && (
                <>
                  <span>·</span>
                  <span>Kelas {profile.className}</span>
                </>
              )}
            </p>
            <div className="pt-1 max-w-xs">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 mb-1">
                <span>Level {level}</span>
                <span>{profile.xp} XP</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full"
                  style={{ width: `${levelProgress}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
            <p className="text-[11px] font-bold uppercase text-slate-500">
              Skor Terbaik
            </p>
            <p className="font-mono text-lg font-extrabold text-slate-900">
              {profile.highestScore}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
            <p className="text-[11px] font-bold uppercase text-slate-500">
              Menang / Gol
            </p>
            <p className="font-mono text-lg font-extrabold text-emerald-700">
              {profile.totalWins}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
            <p className="text-[11px] font-bold uppercase text-slate-500">
              Total Laga
            </p>
            <p className="font-mono text-lg font-extrabold text-slate-900">
              {profile.totalGames}
            </p>
          </div>
        </div>
      </section>

      {/* Main Editor Grid */}
      <form
        onSubmit={handleSave}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* Left: Live 3D Avatar Preview & Badges */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                Avatar 3D di Lapangan
              </h2>
              <span className="text-xs font-mono font-bold text-slate-500">
                #{avatar.jerseyNumber}
              </span>
            </div>

            <AvatarPreview3D avatar={avatar} />

            <p className="text-xs text-slate-500 leading-relaxed">
              Foto profil di atas terpisah dari karakter 3D. Avatar 3D ini muncul langsung saat Anda bermain di stadion maupun duel 1 vs 1.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500" />
              Lencana & Penghargaan ({profile.badges.length})
            </h2>
            {profile.badges.length === 0 ? (
              <p className="text-xs text-slate-500">
                Selesaikan pertandingan atau Mode Tantangan untuk membuka lencana pertama Anda.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {profile.badges.map((badge) => (
                  <span
                    key={badge}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900"
                  >
                    <Shield className="w-3.5 h-3.5 text-amber-600" />
                    {badge}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Identity + Avatar Customization Controls */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
          <div className="space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Identitas Pemain
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1">
                  Kelas
                </label>
                <input
                  type="text"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="Misal: 8A / XI-IPA-2"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1">
                  Nomor Punggung (1–99)
                </label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={avatar.jerseyNumber}
                  onChange={(e) =>
                    setAvatar((prev) => ({
                      ...prev,
                      jerseyNumber: Math.max(
                        1,
                        Math.min(99, Number(e.target.value) || 10)
                      ),
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>
          </div>

          <hr className="border-slate-200" />

          <div className="space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Palette className="w-4 h-4 text-emerald-600" />
              Kustomisasi Karakter 3D
            </h2>

            {/* Model */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                Model Karakter
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {(['male', 'female'] as AvatarModelType[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      setAvatar((prev) => ({
                        ...prev,
                        avatarModel: m,
                        hairStyle:
                          m === 'female' && prev.hairStyle === 'spiky'
                            ? 'ponytail'
                            : prev.hairStyle,
                      }))
                    }
                    className={`py-2.5 px-4 rounded-xl border text-sm font-semibold cursor-pointer ${
                      avatar.avatarModel === m
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {m === 'male' ? 'Karakter Putra' : 'Karakter Putri'}
                  </button>
                ))}
              </div>
            </div>

            {/* Hair & Jersey Style */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                  Gaya Rambut
                </label>
                <select
                  value={avatar.hairStyle}
                  onChange={(e) =>
                    setAvatar((prev) => ({
                      ...prev,
                      hairStyle: e.target.value as HairStyleType,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {HAIR_STYLES.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                  Pola Jersey
                </label>
                <select
                  value={avatar.jerseyStyle}
                  onChange={(e) =>
                    setAvatar((prev) => ({
                      ...prev,
                      jerseyStyle: e.target.value as JerseyStyleType,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {JERSEY_STYLES.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Colors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-2">
                  Warna Jersey Tim
                </label>
                <div className="flex flex-wrap gap-2">
                  {TEAM_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() =>
                        setAvatar((prev) => ({ ...prev, teamColor: c.hex }))
                      }
                      title={c.label}
                      className={`w-9 h-9 rounded-xl border-2 cursor-pointer ${
                        avatar.teamColor === c.hex
                          ? 'border-slate-900 scale-110'
                          : 'border-slate-200'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-2">
                  Warna Sepatu & Aksen
                </label>
                <div className="flex flex-wrap gap-2">
                  {CLEAT_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() =>
                        setAvatar((prev) => ({ ...prev, cleatColor: c.hex }))
                      }
                      title={c.label}
                      className={`w-9 h-9 rounded-xl border-2 cursor-pointer ${
                        avatar.cleatColor === c.hex
                          ? 'border-slate-900 scale-110'
                          : 'border-slate-200'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Profile Frame */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                Bingkai Foto Profil
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {PROFILE_FRAMES.map((frame) => {
                  const unlocked =
                    profile.xp >= frame.minXp ||
                    profile.unlockedItems.includes(frame.id);
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() =>
                        setAvatar((prev) => ({
                          ...prev,
                          profileFrame: frame.id,
                        }))
                      }
                      className={`p-2.5 rounded-xl border text-left text-xs font-semibold cursor-pointer ${
                        avatar.profileFrame === frame.id
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                          : unlocked
                            ? 'border-slate-200 text-slate-700 hover:bg-slate-50'
                            : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <div>{frame.label}</div>
                      <div className="text-[11px] font-normal mt-0.5">
                        {unlocked ? 'Terbuka' : `Butuh ${frame.minXp} XP`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {feedback && (
            <div
              className={`rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border border-red-200 text-red-700'
              }`}
            >
              {feedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Profil & Avatar'}
            </button>
          </div>
        </div>
      </form>
    </main>
  );
}
