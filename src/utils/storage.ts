import {
  GameAttempt,
  GlobalStats,
  PlayerLeaderboardRow,
  SubjectId,
} from '../types/game';

const ATTEMPTS_STORAGE_KEY = 'pikirgoal_attempts_v1';
const LAST_PLAYER_STORAGE_KEY = 'pikirgoal_last_player_v1';

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function cleanPlayerName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function getAttempts(): GameAttempt[] {
  try {
    const raw = localStorage.getItem(ATTEMPTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function saveAttempt(attempt: GameAttempt): GameAttempt[] {
  const existing = getAttempts();
  // Guard against duplicate ID saves
  if (existing.some((item) => item.id === attempt.id)) {
    return existing;
  }
  const updated = [attempt, ...existing];
  try {
    localStorage.setItem(ATTEMPTS_STORAGE_KEY, JSON.stringify(updated));
    localStorage.setItem(LAST_PLAYER_STORAGE_KEY, attempt.playerName);
  } catch {
    // Ignore quota errors gracefully
  }
  return updated;
}

export function getLastPlayerName(): string {
  try {
    return localStorage.getItem(LAST_PLAYER_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function getRecentPlayerNames(): string[] {
  const attempts = getAttempts();
  const seen = new Set<string>();
  const names: string[] = [];
  for (const a of attempts) {
    const norm = normalizeName(a.playerName);
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      names.push(a.playerName);
    }
    if (names.length >= 8) break;
  }
  return names;
}

export function getGlobalStats(attempts: GameAttempt[] = getAttempts()): GlobalStats {
  const uniqueNames = new Set<string>();
  let highestScore = 0;
  let totalGoals = 0;

  for (const attempt of attempts) {
    uniqueNames.add(normalizeName(attempt.playerName));
    if (attempt.score > highestScore) highestScore = attempt.score;
    if (attempt.status === 'berhasil') totalGoals++;
  }

  return {
    totalGames: attempts.length,
    highestScore,
    totalGoals,
    uniquePlayers: uniqueNames.size,
  };
}

export function getPlayerBestScore(
  playerName: string,
  subjectId?: SubjectId,
  attempts: GameAttempt[] = getAttempts()
): number {
  const target = normalizeName(playerName);
  if (!target) return 0;
  let best = 0;
  for (const a of attempts) {
    if (normalizeName(a.playerName) === target) {
      if (!subjectId || a.subjectId === subjectId) {
        if (a.score > best) best = a.score;
      }
    }
  }
  return best;
}

function aggregateLeaderboard(
  filteredAttempts: GameAttempt[],
  searchQuery: string
): PlayerLeaderboardRow[] {
  const map = new Map<string, PlayerLeaderboardRow>();

  for (const attempt of filteredAttempts) {
    const key = normalizeName(attempt.playerName);
    if (!key) continue;

    const current = map.get(key);
    if (!current) {
      map.set(key, {
        playerName: attempt.playerName,
        highestScore: attempt.score,
        totalGames: 1,
        highestStage: attempt.lastCompletedStage,
        totalGoals: attempt.status === 'berhasil' ? 1 : 0,
        lastPlayedAt: attempt.playedAt,
      });
    } else {
      current.totalGames += 1;
      if (attempt.score > current.highestScore) {
        current.highestScore = attempt.score;
        current.playerName = attempt.playerName;
      }
      if (attempt.lastCompletedStage > current.highestStage) {
        current.highestStage = attempt.lastCompletedStage;
      }
      if (attempt.status === 'berhasil') {
        current.totalGoals += 1;
      }
      if (attempt.playedAt > current.lastPlayedAt) {
        current.lastPlayedAt = attempt.playedAt;
      }
    }
  }

  let rows = Array.from(map.values());
  const q = normalizeName(searchQuery);
  if (q) {
    rows = rows.filter((row) => normalizeName(row.playerName).includes(q));
  }

  rows.sort((a, b) => {
    if (b.highestScore !== a.highestScore) return b.highestScore - a.highestScore;
    if (b.highestStage !== a.highestStage) return b.highestStage - a.highestStage;
    if (b.totalGoals !== a.totalGoals) return b.totalGoals - a.totalGoals;
    return a.totalGames - b.totalGames;
  });

  return rows;
}

export function getOverallLeaderboard(
  searchQuery = '',
  attempts: GameAttempt[] = getAttempts()
): PlayerLeaderboardRow[] {
  return aggregateLeaderboard(attempts, searchQuery);
}

export function getSubjectLeaderboard(
  subjectId: SubjectId,
  searchQuery = '',
  attempts: GameAttempt[] = getAttempts()
): PlayerLeaderboardRow[] {
  const filtered = attempts.filter((a) => a.subjectId === subjectId);
  return aggregateLeaderboard(filtered, searchQuery);
}

export function formatDateTimeID(isoString: string): string {
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return isoString;
  }
}

export function formatScore(score: number): string {
  return new Intl.NumberFormat('id-ID').format(score);
}
