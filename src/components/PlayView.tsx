import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Sliders,
  Volume2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  buildMixedOrSubjectPool,
  computeAttemptXpAndBadges,
} from '../data/challenges';
import { buildSessionQuestions } from '../data/questions';
import { AudioVolumes, stadiumAudio } from '../engine3d/audioSystem';
import {
  saveAttemptToFirestore,
  updateUserProfile,
} from '../services/firestoreService';
import {
  STAGE_10_QUESTION_COUNT,
  STAGE_TIME_LIMITS,
  TOTAL_PASSING_STAGES,
  type GameAttempt,
  type GameMode,
  type LearningMaterial,
  type Question,
  type SubjectInfo,
} from '../types/game';
import {
  calculatePassingStageScore,
  calculateStage10Score,
} from '../utils/scoring';
import { formatScore, saveAttempt } from '../utils/storage';
import { ArenaActionMode, FootballArena3D } from './FootballArena3D';

interface PlayViewProps {
  playerName: string;
  subject: SubjectInfo;
  mode?: GameMode;
  customQuestions?: Question[];
  activeMaterial?: LearningMaterial;
  onMatchFinished: (attempt: GameAttempt) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function getStageLimitForMode(mode: GameMode, stageNum: number): number {
  if (mode === 'time_attack') return 90;
  if (mode === 'golden_goal') return 45;
  if (mode === 'survival') return Math.max(8, 23 - stageNum);
  const base = STAGE_TIME_LIMITS[Math.min(9, Math.max(0, stageNum - 1))];
  if (mode === 'perfect_pass') {
    return stageNum === 10 ? 42 : Math.max(7, Math.round(base * 0.65));
  }
  return base;
}

export function PlayView({
  playerName,
  subject,
  mode = 'classic',
  customQuestions,
  activeMaterial,
  onMatchFinished,
}: PlayViewProps) {
  const { profile, setProfileState } = useAuth();

  const sessionQuestions: Question[] = useMemo(() => {
    if (customQuestions && customQuestions.length > 0) {
      return customQuestions;
    }
    if (mode === 'survival' || mode === 'time_attack') {
      return buildMixedOrSubjectPool(subject.id, 30);
    }
    return buildSessionQuestions(subject.id);
  }, [customQuestions, mode, subject.id]);

  // Determine how many passing stages and Stage 10 shots apply
  const isMaterialShort =
    (mode === 'material' || mode === 'teacher_challenge') &&
    sessionQuestions.length < 14;
  const effectiveStage10Count = isMaterialShort
    ? Math.min(STAGE_10_QUESTION_COUNT, Math.max(1, sessionQuestions.length >= 6 ? 5 : 1))
    : STAGE_10_QUESTION_COUNT;
  const effectivePassingCount = isMaterialShort
    ? Math.max(0, sessionQuestions.length - effectiveStage10Count)
    : TOTAL_PASSING_STAGES;

  const initialStage =
    mode === 'golden_goal' || (isMaterialShort && effectivePassingCount === 0)
      ? 10
      : 1;

  const [stage, setStage] = useState<number>(initialStage);
  const [stage10Index, setStage10Index] = useState<number>(0);
  const [qCursor, setQCursor] = useState<number>(0);
  const [completedStages, setCompletedStages] = useState<number>(
    initialStage === 10 ? 9 : 0
  );

  // Scores
  const [score, setScore] = useState<number>(0);
  const [baseScore, setBaseScore] = useState<number>(0);
  const [speedBonus, setSpeedBonus] = useState<number>(0);
  const [goalBonus, setGoalBonus] = useState<number>(0);
  const [correctCount, setCorrectCount] = useState<number>(0);
  const [fastAnswers, setFastAnswers] = useState<number>(0);
  const [fastStreak, setFastStreak] = useState<number>(0);

  // Timers
  const [timeLeft, setTimeLeft] = useState<number>(() =>
    getStageLimitForMode(mode, initialStage)
  );
  const [isClockPaused, setIsClockPaused] = useState<boolean>(false);

  // 3D Arena Choreography & Feedback
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [feedbackStatus, setFeedbackStatus] = useState<
    'none' | 'correct' | 'wrong' | 'timeout'
  >('none');
  const [arenaMode, setArenaMode] = useState<ArenaActionMode>('idle');
  const [actionTrigger, setActionTrigger] = useState<number>(0);
  const [lastPointsDelta, setLastPointsDelta] = useState<number | null>(null);
  const [lastWasFast, setLastWasFast] = useState<boolean>(false);

  // Audio Mixer
  const [showAudioPanel, setShowAudioPanel] = useState<boolean>(false);
  const [volumes, setVolumes] = useState<AudioVolumes>(() =>
    stadiumAudio.getVolumes()
  );

  const hasSavedRef = useRef(false);
  const timeoutHandledRef = useRef(false);
  const transitionTimeoutRef = useRef<number | null>(null);
  const matchStartMsRef = useRef<number>(Date.now());

  const currentQuestion =
    sessionQuestions[qCursor % sessionQuestions.length];
  const currentStageLimit = getStageLimitForMode(mode, stage);
  const isWarningTime =
    mode === 'time_attack'
      ? timeLeft <= 15
      : stage === 10
        ? timeLeft <= 12
        : timeLeft <= 5;

  // Map current stage to 1..10 pitch node for 3D stadium
  const arenaStage =
    mode === 'survival'
      ? ((stage - 1) % 9) + 1
      : stage === 10
        ? 10
        : isMaterialShort && effectivePassingCount > 0
          ? Math.min(
              9,
              Math.max(1, Math.round((stage / effectivePassingCount) * 9))
            )
          : Math.min(10, Math.max(1, stage));

  useEffect(() => {
    stadiumAudio.startMatchAudio();
    return () => {
      stadiumAudio.stopMatchAudio();
      if (transitionTimeoutRef.current !== null) {
        window.clearTimeout(transitionTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (feedbackStatus === 'none') {
      stadiumAudio.setMood(stage === 10 ? 'stage10_question' : 'question');
    }
  }, [stage, feedbackStatus]);

  const finalizeMatch = useCallback(
    (params: {
      status: 'berhasil' | 'gagal';
      lastCompletedStage: number;
      failedStage: number | null;
      failureReason?: 'salah' | 'waktu_habis';
      finalScore: number;
      finalBase: number;
      finalSpeed: number;
      finalGoal: number;
      finalCorrect: number;
      finalFast: number;
      finalStage10Correct: number;
      failedQ?: Question;
    }) => {
      if (hasSavedRef.current) return;
      hasSavedRef.current = true;
      stadiumAudio.stopMatchAudio();

      const durationSeconds = Math.max(
        1,
        Math.round((Date.now() - matchStartMsRef.current) / 1000)
      );

      const reward = profile
        ? computeAttemptXpAndBadges({
            mode,
            status: params.status,
            score: params.finalScore,
            correctCount: params.finalCorrect,
            existingBadges: profile.badges,
            existingXp: profile.xp,
          })
        : { xpEarned: 0, newBadges: [], unlockedItems: [], newTitle: '' };

      const attempt: GameAttempt = {
        id: `pg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        userId: profile?.uid,
        playerName,
        className: profile?.className || '',
        subjectId: subject.id,
        subjectName: subject.name,
        materialId: activeMaterial?.id,
        materialTitle: activeMaterial?.title,
        mode,
        playedAt: new Date().toISOString(),
        score: params.finalScore,
        baseScore: params.finalBase,
        speedBonus: params.finalSpeed,
        goalBonus: params.finalGoal,
        xpEarned: reward.xpEarned,
        lastCompletedStage: params.lastCompletedStage,
        failedStage: params.failedStage,
        status: params.status,
        failureReason: params.failureReason,
        durationSeconds,
        correctCount: params.finalCorrect,
        fastAnswers: params.finalFast,
        stage10Correct: params.finalStage10Correct,
        failedQuestionPrompt: params.failedQ?.prompt,
        correctAnswerText: params.failedQ
          ? params.failedQ.options[params.failedQ.correctIndex]
          : undefined,
      };

      saveAttempt(attempt);

      if (profile) {
        void (async () => {
          try {
            await saveAttemptToFirestore({ attempt, profile });
            const mergedBadges = Array.from(
              new Set([...profile.badges, ...reward.newBadges])
            );
            const mergedUnlocked = Array.from(
              new Set([...profile.unlockedItems, ...reward.unlockedItems])
            );
            const updatedProfile = await updateUserProfile(profile.uid, {
              xp: profile.xp + reward.xpEarned,
              badges: mergedBadges,
              unlockedItems: mergedUnlocked,
              title: reward.newTitle || profile.title,
              highestScore: Math.max(profile.highestScore, params.finalScore),
              totalGames: profile.totalGames + 1,
              totalWins:
                profile.totalWins + (params.status === 'berhasil' ? 1 : 0),
            });
            setProfileState(updatedProfile);
          } catch (err) {
            console.error('Gagal sinkronisasi hasil ke cloud:', err);
          }
        })();
      }

      onMatchFinished(attempt);
    },
    [
      activeMaterial?.id,
      activeMaterial?.title,
      mode,
      onMatchFinished,
      playerName,
      profile,
      setProfileState,
      subject.id,
      subject.name,
    ]
  );

  // Automatic 1-second countdown interval
  useEffect(() => {
    if (isClockPaused || hasSavedRef.current) return;

    const timerId = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timerId);
          return 0;
        }
        const nextVal = prev - 1;
        if (
          nextVal <= 5 ||
          (stage === 10 && nextVal <= 12 && nextVal % 2 === 1)
        ) {
          stadiumAudio.playTensionTick(nextVal <= 5);
        }
        return nextVal;
      });
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [isClockPaused, stage]);

  // Handle timeLeft === 0 timeout cleanly
  useEffect(() => {
    if (timeLeft !== 0 || timeoutHandledRef.current || hasSavedRef.current) {
      return;
    }
    if (isClockPaused && stage <= effectivePassingCount && mode !== 'time_attack') {
      return;
    }
    if (feedbackStatus === 'wrong' || arenaMode === 'goal') return;

    timeoutHandledRef.current = true;
    if (transitionTimeoutRef.current !== null) {
      window.clearTimeout(transitionTimeoutRef.current);
      transitionTimeoutRef.current = null;
    }

    setIsClockPaused(true);

    if (mode === 'time_attack') {
      const wonTimeAttack = correctCount >= 6;
      setFeedbackStatus(wonTimeAttack ? 'correct' : 'timeout');
      setArenaMode(wonTimeAttack ? 'goal' : 'intercepted');
      setActionTrigger((t) => t + 1);
      if (wonTimeAttack) stadiumAudio.playGoalCelebration();
      else stadiumAudio.playFailSequence();

      transitionTimeoutRef.current = window.setTimeout(() => {
        finalizeMatch({
          status: wonTimeAttack ? 'berhasil' : 'gagal',
          lastCompletedStage: completedStages,
          failedStage: wonTimeAttack ? null : stage,
          failureReason: wonTimeAttack ? undefined : 'waktu_habis',
          finalScore: score,
          finalBase: baseScore,
          finalSpeed: speedBonus,
          finalGoal: goalBonus,
          finalCorrect: correctCount,
          finalFast: fastAnswers,
          finalStage10Correct: 0,
        });
      }, 1700);
      return;
    }

    if (mode === 'survival' && correctCount >= 8) {
      setArenaMode('intercepted');
      setFeedbackStatus('timeout');
      setActionTrigger((t) => t + 1);
      stadiumAudio.playFailSequence();
      transitionTimeoutRef.current = window.setTimeout(() => {
        finalizeMatch({
          status: 'berhasil',
          lastCompletedStage: completedStages,
          failedStage: null,
          finalScore: score,
          finalBase: baseScore,
          finalSpeed: speedBonus,
          finalGoal: goalBonus,
          finalCorrect: correctCount,
          finalFast: fastAnswers,
          finalStage10Correct: 0,
        });
      }, 1600);
      return;
    }

    setFeedbackStatus('timeout');
    setArenaMode('intercepted');
    setActionTrigger((t) => t + 1);
    stadiumAudio.setMood('fail');
    stadiumAudio.playFailSequence();

    const completed = stage === 10 ? completedStages : stage - 1;
    transitionTimeoutRef.current = window.setTimeout(() => {
      finalizeMatch({
        status: 'gagal',
        lastCompletedStage: completed,
        failedStage: stage,
        failureReason: 'waktu_habis',
        finalScore: score,
        finalBase: baseScore,
        finalSpeed: speedBonus,
        finalGoal: goalBonus,
        finalCorrect: correctCount,
        finalFast: fastAnswers,
        finalStage10Correct: stage === 10 ? stage10Index : 0,
        failedQ: currentQuestion,
      });
    }, 1600);
  }, [
    timeLeft,
    isClockPaused,
    feedbackStatus,
    arenaMode,
    stage,
    mode,
    effectivePassingCount,
    completedStages,
    score,
    baseScore,
    speedBonus,
    goalBonus,
    correctCount,
    fastAnswers,
    stage10Index,
    currentQuestion,
    finalizeMatch,
  ]);

  const handleAnswer = useCallback(
    (optionIndex: number) => {
      if (
        selectedOption !== null ||
        feedbackStatus !== 'none' ||
        timeoutHandledRef.current ||
        hasSavedRef.current ||
        !currentQuestion
      ) {
        return;
      }

      setSelectedOption(optionIndex);
      const isCorrect = optionIndex === currentQuestion.correctIndex;

      if (!isCorrect) {
        if (mode === 'time_attack') {
          // Time Attack: deduct 5s penalty & move on!
          setFeedbackStatus('wrong');
          setArenaMode('intercepted');
          setActionTrigger((t) => t + 1);
          stadiumAudio.playFailSequence();
          setTimeLeft((prev) => Math.max(1, prev - 5));
          transitionTimeoutRef.current = window.setTimeout(() => {
            setQCursor((c) => c + 1);
            setSelectedOption(null);
            setFeedbackStatus('none');
            setArenaMode('idle');
          }, 900);
          return;
        }

        setIsClockPaused(true);
        setFeedbackStatus('wrong');
        setArenaMode('intercepted');
        setActionTrigger((t) => t + 1);
        stadiumAudio.setMood('fail');
        stadiumAudio.playFailSequence();

        const survivalWon = mode === 'survival' && correctCount >= 8;
        const completed = stage === 10 ? completedStages : stage - 1;
        transitionTimeoutRef.current = window.setTimeout(() => {
          finalizeMatch({
            status: survivalWon ? 'berhasil' : 'gagal',
            lastCompletedStage: completed,
            failedStage: survivalWon ? null : stage,
            failureReason: survivalWon ? undefined : 'salah',
            finalScore: score,
            finalBase: baseScore,
            finalSpeed: speedBonus,
            finalGoal: goalBonus,
            finalCorrect: correctCount,
            finalFast: fastAnswers,
            finalStage10Correct: stage === 10 ? stage10Index : 0,
            failedQ: currentQuestion,
          });
        }, 1650);
        return;
      }

      // CORRECT ANSWER!
      setFeedbackStatus('correct');
      const mult = mode === 'perfect_pass' ? 1.5 : 1;

      if (mode === 'time_attack') {
        const gained = calculatePassingStageScore(
          ((stage - 1) % 9) + 1,
          timeLeft,
          90,
          fastStreak
        );
        const nextScore = score + gained.totalGained;
        setScore(nextScore);
        setBaseScore((b) => b + gained.basePoints);
        setSpeedBonus((s) => s + gained.speedBonus + gained.streakBonus);
        setCorrectCount((c) => c + 1);
        setFastAnswers((f) => f + (gained.isFastAnswer ? 1 : 0));
        setFastStreak((st) => (gained.isFastAnswer ? st + 1 : 0));
        setLastPointsDelta(gained.totalGained);
        setLastWasFast(gained.isFastAnswer);
        setCompletedStages((c) => c + 1);
        setArenaMode('passing');
        setActionTrigger((t) => t + 1);
        stadiumAudio.playPassSuccess(true);

        transitionTimeoutRef.current = window.setTimeout(() => {
          if (timeoutHandledRef.current || hasSavedRef.current) return;
          setStage((s) => (s >= 9 ? 1 : s + 1));
          setQCursor((c) => c + 1);
          setSelectedOption(null);
          setFeedbackStatus('none');
          setArenaMode('idle');
        }, 650);
        return;
      }

      if (mode === 'survival') {
        setIsClockPaused(true);
        const gained = calculatePassingStageScore(
          Math.min(9, stage),
          timeLeft,
          currentStageLimit,
          fastStreak
        );
        const totalGained = Math.round(gained.totalGained * 1.2);
        const nextScore = score + totalGained;
        setScore(nextScore);
        setBaseScore((b) => b + gained.basePoints);
        setSpeedBonus((s) => s + gained.speedBonus + gained.streakBonus);
        setCorrectCount((c) => c + 1);
        setFastAnswers((f) => f + (gained.isFastAnswer ? 1 : 0));
        setFastStreak((st) => (gained.isFastAnswer ? st + 1 : 0));
        setLastPointsDelta(totalGained);
        setLastWasFast(gained.isFastAnswer);
        setCompletedStages(stage);
        setArenaMode('passing');
        setActionTrigger((t) => t + 1);
        stadiumAudio.playPassSuccess(gained.isFastAnswer);

        transitionTimeoutRef.current = window.setTimeout(() => {
          const nextStage = stage + 1;
          setStage(nextStage);
          setQCursor((c) => c + 1);
          setTimeLeft(getStageLimitForMode('survival', nextStage));
          setSelectedOption(null);
          setFeedbackStatus('none');
          setArenaMode('idle');
          setIsClockPaused(false);
        }, 1050);
        return;
      }

      if (stage < 10 && stage <= effectivePassingCount) {
        setIsClockPaused(true);
        const gained = calculatePassingStageScore(
          stage,
          timeLeft,
          currentStageLimit,
          fastStreak
        );
        const totalGained = Math.round(gained.totalGained * mult);
        const nextScore = score + totalGained;
        const nextBase = baseScore + Math.round(gained.basePoints * mult);
        const nextSpeed =
          speedBonus + Math.round((gained.speedBonus + gained.streakBonus) * mult);
        const nextCorrect = correctCount + 1;
        const nextFast = fastAnswers + (gained.isFastAnswer ? 1 : 0);
        const nextStreak = gained.isFastAnswer ? fastStreak + 1 : 0;

        setScore(nextScore);
        setBaseScore(nextBase);
        setSpeedBonus(nextSpeed);
        setCorrectCount(nextCorrect);
        setFastAnswers(nextFast);
        setFastStreak(nextStreak);
        setLastPointsDelta(totalGained);
        setLastWasFast(gained.isFastAnswer);
        setCompletedStages(stage);

        setArenaMode('passing');
        setActionTrigger((t) => t + 1);
        stadiumAudio.setMood('pass');
        stadiumAudio.playPassSuccess(gained.isFastAnswer);

        transitionTimeoutRef.current = window.setTimeout(() => {
          const nextStage =
            stage >= effectivePassingCount ? 10 : stage + 1;
          setStage(nextStage);
          setQCursor((c) => c + 1);
          setTimeLeft(getStageLimitForMode(mode, nextStage));
          setSelectedOption(null);
          setFeedbackStatus('none');
          setArenaMode('idle');
          setIsClockPaused(false);
          if (nextStage === 10) {
            stadiumAudio.playWhistle('start');
          }
        }, 1150);
      } else {
        // STAGE 10: Final shots
        const gained = calculateStage10Score(stage10Index, timeLeft);
        const totalGained = Math.round(gained.totalGained * mult);
        const nextScore = score + totalGained;
        const nextBase = baseScore + Math.round(gained.questionBase * mult);
        const nextSpeed =
          speedBonus + Math.round(gained.timeRemainingBonus * mult);
        const nextGoal = goalBonus + Math.round(gained.goalBonus * mult);
        const nextCorrect = correctCount + 1;
        const nextStage10Done = stage10Index + 1;

        setScore(nextScore);
        setBaseScore(nextBase);
        setSpeedBonus(nextSpeed);
        setGoalBonus(nextGoal);
        setCorrectCount(nextCorrect);
        setLastPointsDelta(totalGained);
        setLastWasFast(true);

        if (nextStage10Done >= effectiveStage10Count) {
          setIsClockPaused(true);
          setCompletedStages(10);
          setArenaMode('goal');
          setActionTrigger((t) => t + 1);
          stadiumAudio.setMood('goal');
          stadiumAudio.playGoalCelebration();

          transitionTimeoutRef.current = window.setTimeout(() => {
            finalizeMatch({
              status: 'berhasil',
              lastCompletedStage: 10,
              failedStage: null,
              finalScore: nextScore,
              finalBase: nextBase,
              finalSpeed: nextSpeed,
              finalGoal: nextGoal,
              finalCorrect: nextCorrect,
              finalFast: fastAnswers,
              finalStage10Correct: effectiveStage10Count,
            });
          }, 2250);
        } else {
          setArenaMode('stage10_advance');
          setActionTrigger((t) => t + 1);
          stadiumAudio.setMood('stage10_shot');
          stadiumAudio.playPassSuccess(true);

          transitionTimeoutRef.current = window.setTimeout(() => {
            if (timeoutHandledRef.current || hasSavedRef.current) return;
            setStage10Index((prev) => prev + 1);
            setQCursor((c) => c + 1);
            setSelectedOption(null);
            setFeedbackStatus('none');
            setArenaMode('idle');
          }, 460);
        }
      }
    },
    [
      selectedOption,
      feedbackStatus,
      currentQuestion,
      mode,
      stage,
      effectivePassingCount,
      effectiveStage10Count,
      stage10Index,
      timeLeft,
      currentStageLimit,
      fastStreak,
      score,
      baseScore,
      speedBonus,
      goalBonus,
      correctCount,
      fastAnswers,
      completedStages,
      finalizeMatch,
    ]
  );

  // Keyboard shortcuts A/B/C/D or 1/2/3/4
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'a' || key === '1') handleAnswer(0);
      else if (key === 'b' || key === '2') handleAnswer(1);
      else if (key === 'c' || key === '3') handleAnswer(2);
      else if (key === 'd' || key === '4') handleAnswer(3);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAnswer]);

  const handleVolumeChange = (key: keyof AudioVolumes, val: number) => {
    const updated = stadiumAudio.setVolumes({ [key]: val });
    setVolumes(updated);
  };

  if (!currentQuestion) return null;

  const showQuestionPanel = feedbackStatus === 'none';

  return (
    <main className="relative w-full h-[calc(100vh-4rem)] min-h-[600px] overflow-hidden bg-slate-950">
      {/* Full-Viewport 2.5D Three.js Third-Person Stadium */}
      <div className="absolute inset-0">
        <FootballArena3D
          currentStage={arenaStage}
          stage10Index={stage10Index}
          actionMode={arenaMode}
          actionTrigger={actionTrigger}
          playerAvatar={profile || undefined}
        />
      </div>

      {/* Top Floating HUD Bar (NO backdrop-blur over WebGL) */}
      <div className="relative z-10 pointer-events-none px-3 sm:px-6 pt-3 sm:pt-4">
        <div className="max-w-7xl mx-auto flex flex-col gap-2">
          <div className="pointer-events-auto bg-slate-950/88 border border-white/15 rounded-2xl px-4 py-2.5 text-white flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-300 flex items-center gap-2 truncate">
                <span className="font-semibold text-white">{playerName}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">
                  {activeMaterial ? activeMaterial.title : subject.name}
                </span>
                {mode !== 'classic' && mode !== 'material' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-300 font-bold uppercase">
                      {mode.replace('_', ' ')}
                    </span>
                  </>
                )}
              </div>
              <div className="font-display text-sm sm:text-base font-extrabold text-white">
                {mode === 'time_attack'
                  ? `Time Attack · ${correctCount} Jawaban Benar`
                  : mode === 'survival'
                    ? `Survival · Operan Ke-${stage}`
                    : stage === 10
                      ? `Tahap 10: Tendangan Akhir · Tembakan ${stage10Index + 1}/${effectiveStage10Count}`
                      : `Tahap ${stage} / ${effectivePassingCount + 1} · Operan ${stage}`}
              </div>
            </div>

            {/* Progress Strip */}
            <div className="hidden lg:flex items-center gap-1">
              {Array.from({ length: 10 }, (_, idx) => {
                const sNum = idx + 1;
                const isDone = sNum <= completedStages;
                const isCurrent = sNum === arenaStage;
                return (
                  <div
                    key={sNum}
                    className={`h-7 px-2 rounded-md flex items-center justify-center font-mono text-[11px] font-bold border ${
                      isDone
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : isCurrent
                          ? 'bg-amber-400 border-amber-300 text-slate-950'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                    }`}
                  >
                    {sNum === 10 ? 'GOL' : sNum}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              <div className="bg-slate-900 border border-white/10 rounded-xl px-3 py-1.5 text-right">
                <div className="text-[10px] font-medium text-slate-400">
                  Skor
                </div>
                <div className="font-mono text-base sm:text-lg font-bold tabular-nums text-emerald-400 leading-tight">
                  {formatScore(score)}
                </div>
              </div>

              <div
                className={`rounded-xl px-3.5 py-1.5 border flex items-center gap-2 ${
                  isWarningTime
                    ? 'bg-red-600 border-red-400 text-white animate-urgent-pulse'
                    : 'bg-slate-900 border-white/15 text-white'
                }`}
                role="timer"
                aria-live="polite"
              >
                {isWarningTime ? (
                  <AlertTriangle className="w-4 h-4 text-amber-200 shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
                <div>
                  <div className="text-[9px] font-semibold uppercase tracking-wider opacity-85">
                    {timeLeft === 0
                      ? 'Habis'
                      : isWarningTime
                        ? 'Kritis'
                        : 'Waktu'}
                  </div>
                  <div className="font-mono text-base sm:text-lg font-bold tabular-nums leading-tight">
                    {timeLeft}d
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowAudioPanel((prev) => !prev)}
                aria-label="Pengaturan audio stadion"
                className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  showAudioPanel
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-slate-900 border-white/15 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Audio</span>
              </button>
            </div>
          </div>

          {/* Countdown bar */}
          <div className="h-1.5 w-full bg-slate-900/80 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ease-linear ${
                isWarningTime
                  ? 'bg-red-500'
                  : timeLeft / currentStageLimit <= 0.5
                    ? 'bg-amber-400'
                    : 'bg-emerald-500'
              }`}
              style={{
                width: `${Math.max(
                  0,
                  Math.min(100, (timeLeft / currentStageLimit) * 100)
                )}%`,
              }}
            />
          </div>

          {showAudioPanel && (
            <div className="pointer-events-auto self-end w-full max-w-xs bg-slate-950/92 border border-white/15 rounded-2xl p-4 text-white shadow-xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                  <span>Pengaturan Audio Stadion</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAudioPanel(false)}
                  aria-label="Tutup panel audio"
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {(['crowd', 'music', 'sfx'] as const).map((channel) => (
                <label key={channel} className="block space-y-1 text-xs">
                  <div className="flex justify-between text-slate-300">
                    <span>
                      {channel === 'crowd'
                        ? 'Suara Penonton'
                        : channel === 'music'
                          ? 'Musik Latar'
                          : 'Efek Suara'}
                    </span>
                    <span className="font-mono tabular-nums">
                      {Math.round(volumes[channel] * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volumes[channel]}
                    onChange={(e) =>
                      handleVolumeChange(channel, parseFloat(e.target.value))
                    }
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Action Outcome Banner */}
      {!showQuestionPanel && (
        <div className="absolute inset-x-0 bottom-6 z-10 px-4 flex justify-center pointer-events-none">
          {arenaMode === 'goal' ? (
            <div className="bg-emerald-700/95 border-2 border-amber-300 text-white px-8 py-4 rounded-2xl text-center shadow-2xl">
              <div className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-amber-200">
                GOL! TENDANGAN PENENTU MASUK!
              </div>
              <div className="text-xs sm:text-sm font-semibold text-emerald-50 mt-1">
                Skor Akhir {formatScore(score)} Poin
              </div>
            </div>
          ) : feedbackStatus === 'correct' ? (
            <div className="bg-slate-950/90 border border-emerald-500/60 text-white px-6 py-3 rounded-2xl flex items-center gap-3 shadow-xl">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <div className="text-sm font-semibold">
                {stage === 10
                  ? `Tembakan ${stage10Index + 1} Akurat!`
                  : `Operan ${stage} Berhasil!`}
                {lastPointsDelta ? ` (+${formatScore(lastPointsDelta)} poin)` : ''}
                {lastWasFast && stage < 10 ? ' · Operan Kilat' : ''}
              </div>
            </div>
          ) : (
            <div className="bg-slate-950/92 border border-red-500/70 text-white px-6 py-3.5 rounded-2xl flex items-center gap-3 shadow-xl max-w-xl">
              <XCircle className="w-5 h-5 text-red-400 shrink-0" />
              <div className="text-sm">
                <div className="font-bold text-red-300">
                  {feedbackStatus === 'timeout'
                    ? `Waktu Habis di Tahap ${stage}!`
                    : mode === 'time_attack'
                      ? 'Salah! (-5 detik)'
                      : stage === 10
                        ? 'Tendangan Ditepis Kiper!'
                        : 'Operan Direbut Pemain Lawan!'}
                </div>
                <div className="text-xs text-slate-300 mt-0.5">
                  {currentQuestion.explanation}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Question HUD Panel */}
      {showQuestionPanel && (
        <div className="absolute inset-x-0 bottom-3 sm:bottom-5 z-10 px-3 sm:px-6 pointer-events-none">
          <section
            aria-label="Panel pertanyaan dalam pertandingan"
            className="pointer-events-auto max-w-4xl mx-auto bg-slate-950/88 border border-white/15 rounded-2xl p-4 sm:p-5 text-white shadow-2xl space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span className="font-semibold text-emerald-300">
                {stage === 10
                  ? `Tendangan Akhir · Pertanyaan ${stage10Index + 1} dari ${effectiveStage10Count}`
                  : `Operan ${stage} · Jawab untuk mengumpan ke rekan #${arenaStage + 1}`}
              </span>
              <div className="flex items-center gap-3">
                {fastStreak > 0 && (
                  <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                    <Zap className="w-3.5 h-3.5" />
                    <span>Rangkaian Cepat {fastStreak}x</span>
                  </span>
                )}
                {isWarningTime && (
                  <span className="inline-flex items-center gap-1 text-red-300 font-bold">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Sisa {timeLeft} detik!</span>
                  </span>
                )}
                <span className="hidden sm:inline text-slate-400">
                  Tombol A, B, C, D
                </span>
              </div>
            </div>

            <h2 className="font-display text-base sm:text-xl font-bold text-white leading-snug">
              {currentQuestion.prompt}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {currentQuestion.options.map((optionText, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleAnswer(idx)}
                  className="w-full text-left rounded-xl px-3.5 py-2.5 sm:py-3 bg-slate-900/90 hover:bg-emerald-600/90 border border-white/15 hover:border-emerald-400 text-white transition-colors flex items-center gap-3 min-h-[46px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
                >
                  <span className="w-7 h-7 rounded-lg bg-slate-800 border border-white/15 font-mono text-xs font-bold flex items-center justify-center shrink-0 text-amber-300">
                    {OPTION_LETTERS[idx]}
                  </span>
                  <span className="text-xs sm:text-sm font-medium leading-snug">
                    {optionText}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
