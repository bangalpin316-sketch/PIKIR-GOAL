import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  LogIn,
  RefreshCw,
  Search,
  Swords,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SUBJECTS } from '../data/subjects';
import { wsClient } from '../lib/wsClient';
import {
  listMultiplayerMatches,
  saveMultiplayerMatchRecord,
  updateUserProfile,
} from '../services/firestoreService';
import type {
  MultiplayerMatchRecord,
  MultiplayerPlayerState,
  SubjectId,
} from '../types/game';
import { ArenaActionMode, FootballArena3D } from './FootballArena3D';

interface RoomSnapshot {
  code: string;
  hostUid: string;
  subjectId: SubjectId;
  subjectName: string;
  status: 'waiting' | 'countdown' | 'playing' | 'revealing' | 'finished';
  players: MultiplayerPlayerState[];
  readyUids: string[];
  currentStage: number;
  totalStages: number;
  timeLimit: number;
  timeRemaining: number;
  countdownRemaining: number;
  durationSeconds: number;
  winnerId: string | null;
  question: {
    id: string;
    prompt: string;
    options: [string, string, string, string];
    difficulty: string;
  } | null;
  lastReveal: {
    stage: number;
    correctIndex: number;
    explanation: string;
    results: Array<{
      uid: string;
      selectedIndex: number | null;
      correct: boolean;
      pointsEarned: number;
    }>;
  } | null;
}

interface MultiplayerViewProps {
  initialRoomCode?: string;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function MultiplayerView({ initialRoomCode = '' }: MultiplayerViewProps) {
  const { profile, signInWithGoogle, setProfileState } = useAuth();

  const [subjectId, setSubjectId] = useState<SubjectId>('pengetahuan_umum');
  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialRoomCode);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [queued, setQueued] = useState<boolean>(false);
  const [queueCount, setQueueCount] = useState<number>(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [actionTrigger, setActionTrigger] = useState<number>(0);
  const [pastMatches, setPastMatches] = useState<MultiplayerMatchRecord[]>([]);
  const savedMatchKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    listMultiplayerMatches(profile.uid, false)
      .then(setPastMatches)
      .catch(() => {});
  }, [profile?.uid]);

  useEffect(() => {
    const unsub = wsClient.subscribe((msg) => {
      if (msg.type === 'match:state' && msg.room) {
        const nextRoom = msg.room as RoomSnapshot;
        setRoom((prev) => {
          if (
            prev &&
            prev.currentStage !== nextRoom.currentStage &&
            nextRoom.status === 'playing'
          ) {
            setSelectedChoice(null);
          }
          if (
            prev?.status !== 'revealing' &&
            nextRoom.status === 'revealing'
          ) {
            setActionTrigger((t) => t + 1);
          }
          if (
            prev?.status !== 'finished' &&
            nextRoom.status === 'finished'
          ) {
            setActionTrigger((t) => t + 1);
          }
          if (nextRoom.status === 'countdown') {
            setSelectedChoice(null);
            savedMatchKeyRef.current = null;
          }
          return nextRoom;
        });
        setQueued(false);
        setErrorMsg(null);
      } else if (msg.type === 'match:queued') {
        setQueued(true);
        setQueueCount(Number(msg.queueCount || 1));
        setErrorMsg(null);
      } else if (msg.type === 'match:queue_cancelled') {
        setQueued(false);
      } else if (msg.type === 'match:error' && typeof msg.error === 'string') {
        setErrorMsg(msg.error);
      } else if (msg.type === 'auth:ok') {
        wsClient.send({ type: 'match:reconnect' });
      }
    });

    if (initialRoomCode && profile) {
      wsClient.send({
        type: 'match:join',
        roomCode: initialRoomCode.trim().toUpperCase(),
      });
    }

    return unsub;
  }, [initialRoomCode, profile?.uid]);

  // Persist finished match to Firestore once
  useEffect(() => {
    if (!room || room.status !== 'finished' || !profile) return;
    if (room.players.length < 2) return;
    const [p1, p2] = room.players;
    const key = `${room.code}_${room.durationSeconds}_${p1.score}_${p2.score}`;
    if (savedMatchKeyRef.current === key) return;
    savedMatchKeyRef.current = key;

    const didWin = room.winnerId === profile.uid;
    const isDraw = room.winnerId === 'draw';
    const myPlayer = room.players.find((p) => p.uid === profile.uid);
    const myScore = myPlayer?.score || 0;
    const xpGain = didWin ? 140 : isDraw ? 90 : 50;

    void (async () => {
      try {
        if (p1.uid === profile.uid || !p1.connected) {
          await saveMultiplayerMatchRecord({
            matchId: `mp_${room.code}_${Date.now().toString(36)}`,
            roomCode: room.code,
            subjectId: room.subjectId,
            subjectName: room.subjectName,
            player1Id: p1.uid,
            player1Name: p1.displayName,
            player2Id: p2.uid,
            player2Name: p2.displayName,
            player1Score: p1.score,
            player2Score: p2.score,
            winnerId: room.winnerId || 'draw',
            durationSeconds: room.durationSeconds,
          });
        }
        const updated = await updateUserProfile(profile.uid, {
          xp: profile.xp + xpGain,
          totalGames: profile.totalGames + 1,
          totalWins: profile.totalWins + (didWin ? 1 : 0),
          highestScore: Math.max(profile.highestScore, myScore),
        });
        setProfileState(updated);
        const fresh = await listMultiplayerMatches(profile.uid, false);
        setPastMatches(fresh);
      } catch {
        // Non-blocking
      }
    })();
  }, [room?.status, room?.code, profile?.uid]);

  const me = useMemo(
    () => room?.players.find((p) => p.uid === profile?.uid) || null,
    [room, profile?.uid]
  );
  const opponent = useMemo(
    () => room?.players.find((p) => p.uid !== profile?.uid) || null,
    [room, profile?.uid]
  );

  if (!profile) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <Swords className="w-7 h-7" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Multiplayer Online 1 vs 1
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Masuk dengan akun Google untuk menantang teman lewat kode room atau bertanding otomatis melawan pemain lain secara real-time di stadion 3D.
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

  const copyInvite = (code: string) => {
    const url = `${window.location.origin}/?room=${code}`;
    void navigator.clipboard.writeText(url);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // ACTIVE 3D MATCH VIEW (countdown, playing, revealing, finished)
  if (room && room.status !== 'waiting') {
    const myResult = room.lastReveal?.results.find(
      (r) => r.uid === profile.uid
    );
    let arenaMode: ArenaActionMode = 'idle';
    if (room.status === 'revealing' && myResult) {
      arenaMode = myResult.correct
        ? room.currentStage === 10
          ? 'goal'
          : 'passing'
        : 'intercepted';
    } else if (room.status === 'finished') {
      arenaMode = room.winnerId === profile.uid ? 'goal' : 'idle';
    }

    return (
      <main className="relative w-full h-[calc(100vh-4rem)] min-h-[600px] overflow-hidden bg-slate-950">
        <div className="absolute inset-0">
          <FootballArena3D
            currentStage={room.currentStage}
            stage10Index={0}
            actionMode={arenaMode}
            actionTrigger={actionTrigger}
            playerAvatar={me?.avatar || profile}
            opponentAvatar={opponent?.avatar}
          />
        </div>

        {/* Top 1v1 Scoreboard HUD */}
        <div className="relative z-10 px-3 sm:px-6 pt-3 pointer-events-none">
          <div className="max-w-6xl mx-auto pointer-events-auto bg-slate-950/90 border border-white/15 rounded-2xl p-3 sm:px-5 text-white grid grid-cols-3 items-center gap-2">
            {/* Player 1 (Me) */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-9 h-9 rounded-xl font-mono text-xs font-extrabold flex items-center justify-center shrink-0 border border-white/25"
                style={{ backgroundColor: me?.avatar.teamColor || '#059669' }}
              >
                #{me?.avatar.jerseyNumber || 10}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">
                  {me?.displayName || profile.displayName} (Anda)
                </div>
                <div className="font-mono text-sm font-extrabold text-emerald-400">
                  {me?.score || 0} poin
                </div>
              </div>
            </div>

            {/* Center Timer & Stage */}
            <div className="text-center">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {room.subjectName} · Tahap {room.currentStage}/10
              </div>
              <div
                className={`inline-flex items-center gap-1.5 font-mono text-lg sm:text-xl font-extrabold mt-0.5 ${
                  room.timeRemaining <= 5 && room.status === 'playing'
                    ? 'text-red-400'
                    : 'text-amber-300'
                }`}
              >
                <Clock className="w-4 h-4" />
                {room.status === 'countdown'
                  ? `Mulai ${room.countdownRemaining}...`
                  : room.status === 'finished'
                    ? 'SELESAI'
                    : `${room.timeRemaining}d`}
              </div>
            </div>

            {/* Player 2 (Opponent) */}
            <div className="flex items-center justify-end gap-2.5 min-w-0 text-right">
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">
                  {opponent?.displayName || 'Lawan'}
                  {!opponent?.connected && ' (Putus)'}
                </div>
                <div className="font-mono text-sm font-extrabold text-sky-400">
                  {opponent?.score || 0} poin
                </div>
              </div>
              <div
                className="w-9 h-9 rounded-xl font-mono text-xs font-extrabold flex items-center justify-center shrink-0 border border-white/25"
                style={{
                  backgroundColor: opponent?.avatar.teamColor || '#DC2626',
                }}
              >
                #{opponent?.avatar.jerseyNumber || 9}
              </div>
            </div>
          </div>
        </div>

        {/* Center Countdown Overlay */}
        {room.status === 'countdown' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
            <div className="bg-slate-950/92 border border-amber-400/50 rounded-3xl px-10 py-8 text-center text-white shadow-2xl">
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                Duel 1 vs 1 Segera Dimulai
              </p>
              <div className="font-display text-6xl font-extrabold text-amber-300 mt-2">
                {room.countdownRemaining}
              </div>
            </div>
          </div>
        )}

        {/* Question / Reveal HUD */}
        {(room.status === 'playing' || room.status === 'revealing') &&
          room.question && (
            <div className="absolute inset-x-0 bottom-4 z-10 px-3 sm:px-6 pointer-events-none">
              <div className="pointer-events-auto max-w-4xl mx-auto bg-slate-950/90 border border-white/15 rounded-2xl p-4 sm:p-5 text-white space-y-3.5 shadow-2xl">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span className="font-bold text-emerald-300">
                    Soal Serentak Tahap {room.currentStage} / 10
                  </span>
                  <span>
                    {opponent?.answeredCurrent
                      ? `${opponent.displayName} sudah menjawab`
                      : `Menunggu ${opponent?.displayName || 'lawan'}...`}
                  </span>
                </div>

                <h2 className="font-display text-base sm:text-xl font-bold leading-snug">
                  {room.question.prompt}
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {room.question.options.map((opt, idx) => {
                    const isMine = selectedChoice === idx;
                    const isRevealed = room.status === 'revealing';
                    const isCorrectOpt =
                      isRevealed && room.lastReveal?.correctIndex === idx;

                    let btnClass =
                      'bg-slate-900 border-white/15 hover:bg-emerald-600/80';
                    if (isRevealed) {
                      if (isCorrectOpt) {
                        btnClass = 'bg-emerald-600 border-emerald-400';
                      } else if (isMine && !isCorrectOpt) {
                        btnClass = 'bg-red-700 border-red-400';
                      } else {
                        btnClass = 'bg-slate-900/60 border-white/10 opacity-70';
                      }
                    } else if (isMine) {
                      btnClass = 'bg-sky-700 border-sky-400';
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={
                          room.status !== 'playing' || selectedChoice !== null
                        }
                        onClick={() => {
                          setSelectedChoice(idx);
                          wsClient.send({
                            type: 'match:answer',
                            roomCode: room.code,
                            stage: room.currentStage,
                            selectedIndex: idx,
                          });
                        }}
                        className={`w-full text-left rounded-xl px-3.5 py-2.5 border text-white flex items-center gap-3 cursor-pointer ${btnClass}`}
                      >
                        <span className="w-7 h-7 rounded-lg bg-slate-800 border border-white/15 font-mono text-xs font-bold flex items-center justify-center shrink-0 text-amber-300">
                          {OPTION_LETTERS[idx]}
                        </span>
                        <span className="text-xs sm:text-sm font-medium">
                          {opt}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {room.status === 'revealing' && room.lastReveal && (
                  <div className="rounded-xl bg-slate-900 border border-white/10 px-4 py-2.5 text-xs flex items-center gap-2.5">
                    {myResult?.correct ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                    )}
                    <span>
                      <strong>
                        {myResult?.correct
                          ? `Benar! +${myResult.pointsEarned} poin.`
                          : 'Kurang tepat.'}
                      </strong>{' '}
                      {room.lastReveal.explanation}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

        {/* Finished Match Overlay */}
        {room.status === 'finished' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-slate-950/65">
            <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center space-y-5 shadow-2xl">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                <Trophy className="w-7 h-7" />
              </div>

              <div>
                <h2 className="font-display text-2xl font-extrabold text-slate-900">
                  {room.winnerId === 'draw'
                    ? 'Pertandingan Berakhir Seri!'
                    : room.winnerId === profile.uid
                      ? 'Selamat! Anda Memenangkan Duel!'
                      : 'Pertandingan Selesai'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {room.subjectName} · Durasi {room.durationSeconds} detik
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {room.players.map((p) => (
                  <div
                    key={p.uid}
                    className={`p-4 rounded-xl border ${
                      room.winnerId === p.uid
                        ? 'bg-emerald-50 border-emerald-400'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-800 truncate">
                      {p.displayName}
                    </p>
                    <p className="font-mono text-2xl font-extrabold text-slate-900 mt-1">
                      {p.score}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {p.correctCount}/10 benar
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                <button
                  type="button"
                  onClick={() =>
                    wsClient.send({
                      type: 'match:rematch',
                      roomCode: room.code,
                    })
                  }
                  disabled={Boolean(me?.rematchReady)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  {me?.rematchReady
                    ? 'Menunggu Lawan Rematch...'
                    : 'Main Lagi (Rematch)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    wsClient.send({ type: 'match:leave', roomCode: room.code });
                    setRoom(null);
                  }}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-bold cursor-pointer"
                >
                  Kembali ke Lobi
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    );
  }

  // WAITING ROOM VIEW
  if (room && room.status === 'waiting') {
    const isHost = room.hostUid === profile.uid;
    const isReady = room.readyUids.includes(profile.uid);

    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase text-emerald-700">
                Ruang Duel 1 vs 1
              </p>
              <h1 className="font-display text-2xl font-extrabold text-slate-900">
                Kode Room: <span className="font-mono">{room.code}</span>
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyInvite(room.code)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold cursor-pointer"
              >
                {copiedCode ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                {copiedCode ? 'Link Tersalin!' : 'Salin Tautan Undang Teman'}
              </button>
              <button
                type="button"
                onClick={() => {
                  wsClient.send({ type: 'match:leave', roomCode: room.code });
                  setRoom(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Keluar
              </button>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase text-slate-500">
                Mata Pelajaran Duel
              </span>
              <p className="font-display text-base font-bold text-slate-900">
                {room.subjectName}
              </p>
            </div>
            {isHost && (
              <select
                value={room.subjectId}
                onChange={(e) =>
                  wsClient.send({
                    type: 'match:set_subject',
                    roomCode: room.code,
                    subjectId: e.target.value,
                  })
                }
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              >
                {SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[0, 1].map((slot) => {
              const p = room.players[slot];
              const pReady = p ? room.readyUids.includes(p.uid) : false;
              return (
                <div
                  key={slot}
                  className={`p-5 rounded-2xl border-2 flex items-center justify-between ${
                    p
                      ? pReady
                        ? 'border-emerald-500 bg-emerald-50/40'
                        : 'border-slate-200 bg-white'
                      : 'border-dashed border-slate-300 bg-slate-50'
                  }`}
                >
                  {p ? (
                    <>
                      <div className="flex items-center gap-3">
                        <div
                          className="w-11 h-11 rounded-xl text-white font-mono text-sm font-extrabold flex items-center justify-center"
                          style={{ backgroundColor: p.avatar.teamColor }}
                        >
                          #{p.avatar.jerseyNumber}
                        </div>
                        <div>
                          <div className="font-display text-base font-bold text-slate-900">
                            {p.displayName}
                          </div>
                          <div className="text-xs text-slate-500">
                            @{p.username}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-bold ${
                          pReady ? 'text-emerald-700' : 'text-amber-600'
                        }`}
                      >
                        {pReady ? 'Siap!' : 'Menunggu'}
                      </span>
                    </>
                  ) : (
                    <div className="text-xs text-slate-500 py-3">
                      Menunggu pemain kedua bergabung dengan kode{' '}
                      <strong className="font-mono text-slate-800">
                        {room.code}
                      </strong>
                      ...
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={isReady || room.players.length < 2}
              onClick={() =>
                wsClient.send({ type: 'match:ready', roomCode: room.code })
              }
              className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
            >
              {room.players.length < 2
                ? 'Menunggu Lawan Masuk...'
                : isReady
                  ? 'Menunggu Lawan Siap...'
                  : 'Siap Bertanding!'}
            </button>
          </div>
        </div>
      </main>
    );
  }

  // LOBBY VIEW
  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <section className="bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 rounded-2xl p-6 sm:p-8 text-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
              <Swords className="w-4 h-4" />
              <span>Duel Real-Time 1 vs 1</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
              Tanding Cepat Satu Lawan Satu di Stadion 3D
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Soal dan waktu disinkronkan langsung oleh server. Jawab lebih cepat dan akurat dari lawan untuk merebut kemenangan!
            </p>
          </div>
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-semibold text-red-700">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Card 1: Create Room */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900">
            1. Buat Room & Undang Teman
          </h2>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
              Mata Pelajaran
            </label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value as SubjectId)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => wsClient.send({ type: 'match:create', subjectId })}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
          >
            Buat Room Baru
          </button>
        </div>

        {/* Card 2: Join Room */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900">
            2. Gabung dengan Kode Room
          </h2>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
              Kode Room (6 Karakter)
            </label>
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) =>
                setJoinCodeInput(
                  e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                )
              }
              maxLength={8}
              placeholder="Contoh: PK4G7M"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm uppercase tracking-wider"
            />
          </div>
          <button
            type="button"
            onClick={() =>
              wsClient.send({ type: 'match:join', roomCode: joinCodeInput })
            }
            disabled={joinCodeInput.trim().length < 4}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
          >
            <Search className="w-4 h-4" />
            Masuk Room
          </button>
        </div>

        {/* Card 3: Random Matchmaking */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900">
            3. Cari Lawan Otomatis
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Sistem akan memasangkan Anda dengan pemain lain yang sedang online di antrean pertandingan.
          </p>
          {queued ? (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 flex items-center gap-2">
                <Users className="w-4 h-4 shrink-0" />
                <span>Mencari lawan... ({queueCount} pemain di antrean)</span>
              </div>
              <button
                type="button"
                onClick={() => wsClient.send({ type: 'match:cancel_queue' })}
                className="w-full py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Batalkan Pencarian
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() =>
                wsClient.send({ type: 'match:queue', subjectId: 'any' })
              }
              className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold cursor-pointer"
            >
              Mulai Matchmaking Acak
            </button>
          )}
        </div>
      </div>

      {/* Past 1v1 Matches */}
      {pastMatches.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Riwayat Duel 1 vs 1 Anda
          </h2>
          <div className="divide-y divide-slate-100">
            {pastMatches.slice(0, 10).map((m) => (
              <div
                key={m.id}
                className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900">
                    {m.player1Name} ({m.player1Score})
                  </span>{' '}
                  vs{' '}
                  <span className="font-bold text-slate-900">
                    {m.player2Name} ({m.player2Score})
                  </span>
                  <span className="text-slate-500 ml-2">· {m.subjectName}</span>
                </div>
                <div className="font-bold text-emerald-700">
                  {m.winnerId === 'draw'
                    ? 'Seri'
                    : m.winnerId === profile.uid
                      ? 'Menang'
                      : 'Kalah'}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
