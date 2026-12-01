import { useState } from 'react';
import {
  GraduationCap,
  LogIn,
  LogOut,
  Menu,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { GamePage } from '../types/game';

interface NavbarProps {
  currentPage: GamePage;
  onNavigate: (page: GamePage) => void;
  isPlaying: boolean;
  onRequestExitMatch: () => void;
}

export function Navbar({
  currentPage,
  onNavigate,
  isPlaying,
  onRequestExitMatch,
}: NavbarProps) {
  const { profile, isTeacher, loading, signInWithGoogle, signOutUser } =
    useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const primaryNavItems: { page: GamePage; label: string }[] = [
    { page: 'home', label: 'Beranda' },
    { page: 'challenge', label: 'Tantangan' },
    { page: 'multiplayer', label: 'Duel 1v1' },
    { page: 'football_history', label: 'Sejarah Bola' },
    { page: 'leaderboard', label: 'Peringkat' },
    { page: 'chat', label: 'Chat' },
  ];

  const mobileOnlyExtraItems: { page: GamePage; label: string }[] = [
    { page: 'setup', label: 'Pilih Mapel / Kode Guru' },
    { page: 'history', label: 'Riwayat Laga' },
    { page: 'profile', label: 'Profil & Avatar 3D' },
  ];

  const handleNavClick = (page: GamePage) => {
    setMobileMenuOpen(false);
    if (isPlaying) {
      onRequestExitMatch();
      return;
    }
    onNavigate(page);
  };

  return (
    <header
      className={`sticky top-0 z-30 border-b border-slate-200 ${
        isPlaying ? 'bg-white' : 'bg-white/95 backdrop-blur-sm'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          className="font-display text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600"
        >
          PIKIR<span className="text-emerald-600">GOAL</span>
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Navigasi utama"
          className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600"
        >
          {primaryNavItems.map((item) => {
            const active = currentPage === item.page;
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => handleNavClick(item.page)}
                className={`py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 ${
                  active
                    ? 'text-slate-900 border-emerald-600 font-semibold'
                    : 'border-transparent hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}

          {isTeacher && (
            <button
              type="button"
              onClick={() => handleNavClick('teacher')}
              className={`inline-flex items-center gap-1.5 py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 ${
                currentPage === 'teacher'
                  ? 'text-emerald-800 border-emerald-600 font-bold'
                  : 'text-emerald-700 border-transparent hover:border-emerald-300 font-semibold'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              <span>Panel Guru</span>
            </button>
          )}
        </nav>

        {/* Zone 3: Account + Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isPlaying ? (
            <button
              type="button"
              onClick={onRequestExitMatch}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Keluar Laga
            </button>
          ) : (
            <>
              {!loading &&
                (profile ? (
                  <div className="hidden sm:flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleNavClick('profile')}
                      title="Profil & Kustomisasi Avatar 3D"
                      className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        currentPage === 'profile'
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {profile.photoDataUrl ? (
                        <img
                          src={profile.photoDataUrl}
                          alt={profile.displayName}
                          className="w-5 h-5 rounded-full object-cover"
                        />
                      ) : (
                        <span
                          className="w-5 h-5 rounded-full text-white text-[10px] font-bold flex items-center justify-center shrink-0"
                          style={{ backgroundColor: profile.teamColor }}
                        >
                          {profile.displayName.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span className="max-w-[110px] truncate">
                        {profile.displayName}
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700">
                        {isTeacher ? 'Guru' : 'Siswa'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void signOutUser()}
                      title="Keluar akun"
                      aria-label="Keluar akun"
                      className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Masuk Google</span>
                  </button>
                ))}

              <button
                type="button"
                onClick={() => handleNavClick('setup')}
                className="px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                Mulai Main
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label="Buka menu navigasi"
                aria-expanded={mobileMenuOpen}
                className="lg:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {mobileMenuOpen ? (
                  <X className="w-5 h-5" />
                ) : (
                  <Menu className="w-5 h-5" />
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Responsive Mobile / Tablet Drawer Menu */}
      {!isPlaying && mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3 shadow-md">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {[...primaryNavItems, ...mobileOnlyExtraItems].map((item) => {
              const active = currentPage === item.page;
              return (
                <button
                  key={item.page}
                  type="button"
                  onClick={() => handleNavClick(item.page)}
                  className={`text-left px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200/60'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            {isTeacher && (
              <button
                type="button"
                onClick={() => handleNavClick('teacher')}
                className={`text-left px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  currentPage === 'teacher'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}
              >
                <GraduationCap className="w-4 h-4" />
                <span>Panel Guru</span>
              </button>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
            {profile ? (
              <>
                <button
                  type="button"
                  onClick={() => handleNavClick('profile')}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <User className="w-4 h-4 text-emerald-600" />
                  <span>
                    {profile.displayName} ({isTeacher ? 'Guru' : 'Siswa'})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void signOutUser();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 rounded-lg cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void signInWithGoogle();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Masuk dengan Akun Google</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
