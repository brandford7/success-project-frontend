export interface MyStats {
  totalPoints: number;
  level: number;
  pointsForNextLevel: number;
  predictionsSettled: number;
  predictionsCorrect: number;
  accuracy: number;
  currentWinStreak: number;
  longestWinStreak: number;
  currentLoginStreak: number;
  longestLoginStreak: number;
  allTimeRank: number | null;
}

export interface Streaks {
  currentLoginStreak: number;
  longestLoginStreak: number;
  checkedInToday: boolean;
  currentWinStreak: number;
  longestWinStreak: number;
  nextMilestone: { days: number; bonus: number } | null;
}

export interface Badge {
  id?: string;
  code?: string;
  name: string;
  description?: string;
  icon?: string;
  points?: number;
  unlockedAt?: string;
  badge?: Badge;
  [key: string]: any;
}

export type LeaderboardPeriod = "all_time" | "monthly" | "weekly";

export interface LeaderboardRow {
  /** competition rank (ties share it) */
  rank: number;
  /** stable display order */
  position?: number;
  tied?: boolean;
  points: number;
  userId: string;
  displayName: string;
}

export interface LeaderboardResponse {
  period: LeaderboardPeriod;
  periodKey: string;
  data: LeaderboardRow[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  me: { rank: number; points: number; tied?: boolean; position?: number } | null;
}

export type PredictedOutcome = "win" | "lose" | "void";

export interface Prediction {
  id: string;
  tipId: string;
  predictedOutcome: PredictedOutcome;
  predictedHomeScore?: number | null;
  predictedAwayScore?: number | null;
  status?: string;
  pointsAwarded?: number | null;
  createdAt: string;
  tip?: any;
  [key: string]: any;
}
