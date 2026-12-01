import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChallengeModeView } from './components/ChallengeModeView';
import { ChatHubView } from './components/ChatHubView';
import { HistoryCenterView } from './components/HistoryCenterView';
import { HistoryView } from './components/HistoryView';
import { HomeView } from './components/HomeView';
import { LeaderboardView } from './components/LeaderboardView';
import { MultiplayerView } from './components/MultiplayerView';
import { Navbar } from './components/Navbar';
import { OnboardingModal } from './components/OnboardingModal';
import { PlayView } from './components/PlayView';
import { ProfileView } from './components/ProfileView';
import { ResultView } from './components/ResultView';
import { SetupView } from './components/SetupView';
import { TeacherDashboardView } from './components/TeacherDashboardView';
import { useAuth } from './contexts/AuthContext';
import { getSubjectById } from './data/subjects';
import { wsClient } from './lib/wsClient';
import { listUserAttempts } from './services/firestoreService';
import type {
  GameAttempt,
  GameMode,
  GamePage,
  LearningMaterial,
  Question,
  SubjectInfo,
} from './types/game';
import {
  getAttempts,
  getGlobalStats,
  getLastPlayerName,
  getRecentPlayerNames,
} from './utils/storage';

function mergeAttemptLists(
  cloud: GameAttempt[],
  local: GameAttempt[]
): GameAttempt[] {
  const map = new Map<string, GameAttempt>();
  for (const item of [...cloud, ...local]) {
    if (!map.has(item.id)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.playedAt).getTime() - new Date(a.playedAt).getTime()
  );
}

export default function App() {
  const { profile, getIdToken } = useAuth();

  const initialQueryParams = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      accessCode: (params.get('code') || '').trim().toUpperCase(),
      roomCode: (params.get('room') || '').trim().toUpperCase(),
    };
  }, []);

  const [page, setPage] = useState<GamePage>(() => {
    if (initialQueryParams.roomCode) return 'multiplayer';
    if (initialQueryParams.accessCode) return 'setup';
    return 'home';
  });

  const [localAttempts, setLocalAttempts] = useState<GameAttempt[]>(() =>
    getAttempts()
  );
  const [cloudAttempts, setCloudAttempts] = useState<GameAttempt[]>([]);
  const attempts = useMemo(
    () => mergeAttemptLists(cloudAttempts, localAttempts),
    [cloudAttempts, localAttempts]
  );

  const [playerName, setPlayerName] = useState<string>(() =>
    getLastPlayerName()
  );
  const [selectedSubject, setSelectedSubject] = useState<SubjectInfo | null>(
    () => getSubjectById('ppkn') || null
  );
  const [activeMode, setActiveMode] = useState<GameMode>('classic');
  const [customQuestions, setCustomQuestions] = useState<
    Question[] | undefined
  >(undefined);
  const [activeMaterial, setActiveMaterial] = useState<
    LearningMaterial | undefined
  >(undefined);
  const [latestAttempt, setLatestAttempt] = useState<GameAttempt | null>(null);
  const [matchSessionKey, setMatchSessionKey] = useState<number>(1);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);

  // Sync authenticated profile into WebSocket client for Multiplayer 1v1 & Real-Time Chat
  useEffect(() => {
    wsClient.configure(getIdToken, profile);
  }, [getIdToken, profile]);

  useEffect(() => {
    return () => {
      wsClient.disconnect();
    };
  }, []);

  // Load cloud attempts for signed-in user
  useEffect(() => {
    if (!profile?.uid) {
      setCloudAttempts([]);
      return;
    }
    if (!playerName.trim()) {
      setPlayerName(profile.displayName);
    }
    listUserAttempts(profile.uid)
      .then((rows) => setCloudAttempts(rows))
      .catch(() => {});
  }, [profile?.uid, profile?.displayName]);

  const globalStats = useMemo(() => getGlobalStats(attempts), [attempts]);
  const recentNames = useMemo(() => getRecentPlayerNames(), [localAttempts]);

  const handleConfirmStart = useCallback(
    (
      confirmedName: string,
      subject: SubjectInfo,
      options?: {
        mode?: GameMode;
        customQuestions?: Question[];
        material?: LearningMaterial;
      }
    ) => {
      setPlayerName(confirmedName);
      setSelectedSubject(subject);
      setActiveMode(options?.mode || 'classic');
      setCustomQuestions(options?.customQuestions);
      setActiveMaterial(options?.material);
      setMatchSessionKey((prev) => prev + 1);
      setPage('play');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleStartChallenge = useCallback(
    (params: {
      mode: GameMode;
      subject: SubjectInfo;
      questions?: Question[];
      material?: LearningMaterial;
    }) => {
      const resolvedName =
        profile?.displayName || playerName.trim() || 'Pemain PIKIRGOAL';
      setPlayerName(resolvedName);
      setSelectedSubject(params.subject);
      setActiveMode(params.mode);
      setCustomQuestions(params.questions);
      setActiveMaterial(params.material);
      setMatchSessionKey((prev) => prev + 1);
      setPage('play');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [profile?.displayName, playerName]
  );

  const handleStartFootballHistoryQuiz = useCallback(() => {
    const historySub = getSubjectById('sejarah_sepak_bola');
    if (!historySub) return;
    setSelectedSubject(historySub);
    setActiveMode('classic');
    setCustomQuestions(undefined);
    setActiveMaterial(undefined);

    const activeName = profile?.displayName || playerName.trim();
    if (activeName) {
      setPlayerName(activeName);
      setMatchSessionKey((prev) => prev + 1);
      setPage('play');
    } else {
      setPage('setup');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [profile?.displayName, playerName]);

  const handleMatchFinished = useCallback(
    (attempt: GameAttempt) => {
      setLocalAttempts(getAttempts());
      if (profile?.uid) {
        listUserAttempts(profile.uid)
          .then((rows) => setCloudAttempts(rows))
          .catch(() => {});
      }
      setLatestAttempt(attempt);
      setPage('result');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [profile?.uid]
  );

  const handlePlayAgainSameSetup = useCallback(() => {
    if (!playerName || !selectedSubject) {
      setPage('setup');
      return;
    }
    setMatchSessionKey((prev) => prev + 1);
    setPage('play');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [playerName, selectedSubject]);

  const handleNavigate = useCallback((target: GamePage) => {
    setPage(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const isPlaying = page === 'play';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        currentPage={page}
        onNavigate={handleNavigate}
        isPlaying={isPlaying}
        onRequestExitMatch={() => setShowExitConfirm(true)}
      />

      <div className="flex-1">
        {page === 'home' && (
          <HomeView
            stats={globalStats}
            onStartSetup={() => handleNavigate('setup')}
            onNavigate={handleNavigate}
          />
        )}

        {page === 'setup' && (
          <SetupView
            initialPlayerName={profile?.displayName || playerName}
            initialSubjectId={selectedSubject?.id || null}
            initialAccessCode={initialQueryParams.accessCode}
            recentNames={recentNames}
            onConfirmStart={handleConfirmStart}
            onBackHome={() => handleNavigate('home')}
          />
        )}

        {page === 'play' && selectedSubject && (
          <PlayView
            key={matchSessionKey}
            playerName={playerName || profile?.displayName || 'Pemain'}
            subject={selectedSubject}
            mode={activeMode}
            customQuestions={customQuestions}
            activeMaterial={activeMaterial}
            onMatchFinished={handleMatchFinished}
          />
        )}

        {page === 'result' && latestAttempt && (
          <ResultView
            attempt={latestAttempt}
            allAttempts={attempts}
            onPlayAgainSameSetup={handlePlayAgainSameSetup}
            onChangeSetup={() => handleNavigate('setup')}
            onNavigate={handleNavigate}
          />
        )}

        {page === 'history' && (
          <HistoryView
            attempts={attempts}
            onStartNewGame={() => handleNavigate('setup')}
          />
        )}

        {page === 'leaderboard' && (
          <LeaderboardView
            attempts={attempts}
            onStartNewGame={() => handleNavigate('setup')}
          />
        )}

        {page === 'challenge' && (
          <ChallengeModeView onStartChallenge={handleStartChallenge} />
        )}

        {page === 'multiplayer' && (
          <MultiplayerView initialRoomCode={initialQueryParams.roomCode} />
        )}

        {page === 'football_history' && (
          <HistoryCenterView
            onStartFootballHistoryQuiz={handleStartFootballHistoryQuiz}
          />
        )}

        {page === 'profile' && <ProfileView />}

        {page === 'chat' && <ChatHubView />}

        {page === 'teacher' && <TeacherDashboardView />}
      </div>

      {!isPlaying && (
        <footer className="border-t border-slate-200 bg-white mt-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              PIKIRGOAL · Platform Edukasi Kuis Sepak Bola 2,5D Interaktif
            </span>
            <span>
              {profile
                ? `Masuk sebagai ${profile.displayName} · Sinkronisasi cloud aktif`
                : 'Masuk dengan Google untuk duel 1v1, materi guru, chat, dan sinkronisasi cloud'}
            </span>
          </div>
        </footer>
      )}

      <OnboardingModal />

      {/* In-app Exit Match Confirmation Modal */}
      {showExitConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-match-title"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl">
            <div className="space-y-2">
              <h2
                id="exit-match-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Keluar dari Pertandingan?
              </h2>
              <p className="text-sm text-slate-600">
                Pertandingan sedang berlangsung. Jika keluar sekarang, sesi ini
                akan dibatalkan dan belum tercatat di riwayat.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Lanjut Bermain
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  setPage('setup');
                }}
                className="px-4 py-2.5 text-sm font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer"
              >
                Ya, Keluar Laga
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
