import { useState, type FormEvent } from 'react';
import { UserCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { sanitizeUsername } from '../services/firestoreService';
import type { AvatarModelType } from '../types/game';

export function OnboardingModal() {
  const { firebaseUser, needsOnboarding, completeOnboarding, signOutUser } =
    useAuth();

  const [displayName, setDisplayName] = useState(
    firebaseUser?.displayName || ''
  );
  const [username, setUsername] = useState(
    sanitizeUsername(firebaseUser?.displayName || firebaseUser?.email?.split('@')[0] || '')
  );
  const [className, setClassName] = useState('');
  const [avatarModel, setAvatarModel] = useState<AvatarModelType>('male');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!needsOnboarding || !firebaseUser) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await completeOnboarding({
        displayName: displayName.trim(),
        username: sanitizeUsername(username || displayName),
        className: className.trim(),
        avatarModel,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan profil awal.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Lengkapi Profil Pemain
            </h2>
            <p className="text-xs text-slate-500">
              Siapkan identitas & model avatar 3D Anda sebelum turun ke lapangan.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1">
              Nama Lengkap
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Contoh: Bima Pratama"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1">
                Username
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="bima_10"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1">
                Kelas / Rombel
              </label>
              <input
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="Contoh: 8A / X-IPA-1"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Model Karakter 3D Awal
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {(['male', 'female'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAvatarModel(m)}
                  className={`py-2.5 px-3 rounded-xl border text-sm font-semibold cursor-pointer ${
                    avatarModel === m
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {m === 'male' ? 'Pemain Putra' : 'Pemain Putri'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
          >
            Ganti Akun
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
          >
            {submitting ? 'Menyimpan...' : 'Simpan & Masuk Arena'}
          </button>
        </div>
      </form>
    </div>
  );
}
