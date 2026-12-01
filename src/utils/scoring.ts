export interface PassScoreResult {
  basePoints: number;
  speedBonus: number;
  streakBonus: number;
  totalGained: number;
  isFastAnswer: boolean;
}

/**
 * Calculates points for passing stages 1 to 9.
 * Rewards accuracy (progressive stage base points), speed (remaining time ratio), and fast-answer streaks.
 */
export function calculatePassingStageScore(
  stage: number,
  timeLeft: number,
  timeLimit: number,
  currentFastStreak: number
): PassScoreResult {
  const basePoints = 100 + (stage - 1) * 20; // Stage 1: 100 -> Stage 9: 260
  const ratio = Math.max(0, Math.min(1, timeLeft / timeLimit));
  const speedBonus = Math.round(ratio * 120);
  const isFastAnswer = ratio >= 0.6; // Answered within first 40% of allotted time
  const streakBonus = isFastAnswer ? Math.min(100, (currentFastStreak + 1) * 20) : 0;

  return {
    basePoints,
    speedBonus,
    streakBonus,
    totalGained: basePoints + speedBonus + streakBonus,
    isFastAnswer,
  };
}

/**
 * Calculates points for each of the 5 rapid-fire questions in Stage 10,
 * plus the Goal victory bonus on the 5th correct answer.
 */
export function calculateStage10Score(
  questionIndexInStage10: number, // 0..4
  remainingStage10Seconds: number
): {
  questionBase: number;
  goalBonus: number;
  timeRemainingBonus: number;
  totalGained: number;
} {
  const questionBase = 160;
  const isFinalShot = questionIndexInStage10 === 4;
  const goalBonus = isFinalShot ? 500 : 0;
  const timeRemainingBonus = isFinalShot
    ? Math.max(0, Math.round(remainingStage10Seconds * 15))
    : 0;

  return {
    questionBase,
    goalBonus,
    timeRemainingBonus,
    totalGained: questionBase + goalBonus + timeRemainingBonus,
  };
}
