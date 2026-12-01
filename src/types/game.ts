export type SubjectId =
  | 'ppkn'
  | 'sejarah'
  | 'matematika'
  | 'bahasa_indonesia'
  | 'bahasa_inggris'
  | 'geografi'
  | 'ipa'
  | 'ekonomi'
  | 'sosiologi'
  | 'pengetahuan_umum'
  | 'sejarah_sepak_bola';

export interface SubjectInfo {
  id: SubjectId;
  name: string;
  shortName: string;
  focus: string;
  description: string;
  accentHex: string;
  iconKey:
    | 'shield'
    | 'landmark'
    | 'calculator'
    | 'book'
    | 'languages'
    | 'globe'
    | 'atom'
    | 'trending'
    | 'users'
    | 'compass'
    | 'trophy';
}

export type Difficulty = 'mudah' | 'sedang' | 'sulit';

export interface Question {
  id: string;
  subjectId: SubjectId;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  difficulty: Difficulty;
  explanation: string;
  approved?: boolean;
  materialId?: string;
}

export type GamePage =
  | 'home'
  | 'setup'
  | 'play'
  | 'result'
  | 'history'
  | 'leaderboard'
  | 'challenge'
  | 'multiplayer'
  | 'football_history'
  | 'profile'
  | 'chat'
  | 'teacher';

export type GameMode =
  | 'classic'
  | 'material'
  | 'time_attack'
  | 'perfect_pass'
  | 'golden_goal'
  | 'survival'
  | 'daily_challenge'
  | 'teacher_challenge';

export type FailureReason = 'salah' | 'waktu_habis';

export interface GameAttempt {
  id: string;
  userId?: string;
  playerName: string;
  className?: string;
  subjectId: SubjectId;
  subjectName: string;
  materialId?: string;
  materialTitle?: string;
  mode?: GameMode;
  playedAt: string;
  score: number;
  baseScore: number;
  speedBonus: number;
  goalBonus: number;
  xpEarned?: number;
  lastCompletedStage: number; // 0 to 10 (or higher in survival/time_attack)
  failedStage: number | null;
  status: 'berhasil' | 'gagal';
  failureReason?: FailureReason;
  durationSeconds?: number;
  correctCount: number;
  fastAnswers: number;
  stage10Correct: number;
  failedQuestionPrompt?: string;
  correctAnswerText?: string;
}

export interface PlayerLeaderboardRow {
  playerName: string;
  highestScore: number;
  totalGames: number;
  highestStage: number;
  totalGoals: number;
  lastPlayedAt: string;
}

export interface GlobalStats {
  totalGames: number;
  highestScore: number;
  totalGoals: number;
  uniquePlayers: number;
}

export type UserRole = 'student' | 'teacher';
export type AvatarModelType = 'male' | 'female';
export type HairStyleType = 'spiky' | 'swept' | 'ponytail' | 'bob' | 'fade';
export type JerseyStyleType = 'classic' | 'stripes' | 'sash' | 'halves';
export type ProfileFrameType = 'standard' | 'emerald_pro' | 'golden_striker' | 'legend_crown';

export interface AvatarConfig {
  avatarModel: AvatarModelType;
  hairStyle: HairStyleType;
  jerseyStyle: JerseyStyleType;
  jerseyNumber: number;
  teamColor: string;
  cleatColor: string;
  profileFrame: ProfileFrameType;
}

export interface UserProfile extends AvatarConfig {
  uid: string;
  displayName: string;
  username: string;
  role: UserRole;
  className: string;
  photoDataUrl?: string;
  title: string;
  xp: number;
  badges: string[];
  unlockedItems: string[];
  highestScore: number;
  totalGames: number;
  totalWins: number;
  createdAt: string;
  updatedAt: string;
}

export type MaterialSourceType = 'text' | 'pdf' | 'docx' | 'pptx';
export type MaterialVisibility = 'public' | 'class' | 'students';

export interface LearningMaterial {
  id: string;
  ownerId: string;
  ownerName: string;
  subjectId: SubjectId | string;
  subjectName: string;
  title: string;
  description: string;
  sourceType: MaterialSourceType;
  summaryText: string;
  accessCode: string;
  visibility: MaterialVisibility;
  targetClass: string;
  allowedStudentIds: string[];
  scheduleStart: string;
  scheduleEnd: string;
  timeLimitMinutes: number;
  maxAttempts: number;
  published: boolean;
  questionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialQuestion extends Question {
  materialId: string;
  ownerId: string;
  approved: boolean;
  createdAt: string;
}

export interface LeaderboardEntryRecord {
  id: string;
  userId: string;
  playerName: string;
  username: string;
  className: string;
  subjectId: string; // 'overall' or SubjectId
  highestScore: number;
  weeklyScore: number;
  monthlyScore: number;
  weekKey: string;
  monthKey: string;
  totalWins: number;
  totalGames: number;
  highestStage: number;
  xp: number;
  isPublic: boolean;
  updatedAt: string;
}

export interface MultiplayerPlayerState {
  uid: string;
  displayName: string;
  username: string;
  avatar: AvatarConfig;
  score: number;
  stage: number; // 1 to 10
  correctCount: number;
  answeredCurrent: boolean;
  lastAnswerCorrect: boolean | null;
  connected: boolean;
  rematchReady: boolean;
}

export interface MultiplayerMatchRecord {
  id: string;
  roomCode: string;
  subjectId: string;
  subjectName: string;
  player1Id: string;
  player1Name: string;
  player2Id: string;
  player2Name: string;
  participantIds: [string, string];
  player1Score: number;
  player2Score: number;
  winnerId: string;
  durationSeconds: number;
  playedAt: string;
}

export type ChatChannelType = 'global' | 'class' | 'challenge' | 'private';

export interface ChatMessageRecord {
  id: string;
  channelType: ChatChannelType;
  channelKey: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  recipientId?: string;
  text: string;
  deleted: boolean;
  createdAt: string;
}

export interface ChatReportRecord {
  id: string;
  reporterId: string;
  messageId: string;
  reportedUserId: string;
  reason: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export interface ChallengeModeDefinition {
  id: Exclude<GameMode, 'classic' | 'material'>;
  name: string;
  tagline: string;
  description: string;
  rules: string[];
  targetLabel: string;
  timerLabel: string;
  rewardXpBonus: number;
  rewardBadgeId: string;
  rewardBadgeName: string;
  accentClass: string;
}

export interface FootballHistoryModule {
  id: string;
  order: number;
  era: string;
  title: string;
  subtitle: string;
  keyYear: string;
  summary: string;
  keyFacts: string[];
  quizHints: string;
}

export const STAGE_TIME_LIMITS: readonly number[] = [
  30, // Operan 1
  27, // Operan 2
  25, // Operan 3
  22, // Operan 4
  20, // Operan 5
  18, // Operan 6
  15, // Operan 7
  12, // Operan 8
  10, // Operan 9
  60, // Tahap 10 (5 pertanyaan)
];

export const STAGE_10_QUESTION_COUNT = 5;
export const TOTAL_PASSING_STAGES = 9;
export const TOTAL_STAGES = 10;

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  avatarModel: 'male',
  hairStyle: 'spiky',
  jerseyStyle: 'classic',
  jerseyNumber: 10,
  teamColor: '#059669',
  cleatColor: '#F59E0B',
  profileFrame: 'standard',
};
