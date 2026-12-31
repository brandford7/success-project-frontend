export enum TipStatus {
  PENDING = "pending",
  WON = "won",
  LOST = "lost",
  VOID = "void",
}

export interface Tip {
  id: string;
  match: string;
  league: string;
  pick: string;
  category: string;
  odds: number;
  country: string;
  reasoning: string | null;
  /** admin responses only: set when an admin hid a tipster tip's reasoning (the text is then for admins only) */
  reasoningHiddenAt?: string | null;
  kickoffTime: string;
  status: TipStatus;
  resultNotes: string | null;
  isVip: boolean;
  homeScore?: number | null;
  awayScore?: number | null;
  /** admin only: when a scheduled tip becomes public (null / absent = published) */
  publishAt?: string | null;
  createdBy: { id: string };
  /** admin lists with source=tipster|all only: whose tip it is (house tips have none) */
  tipster?: { id: string; handle: string; displayName: string; status: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTipDto {
  match: string;
  league: string;
  pick: string;
  category: string;
  odds: number;
  reasoning?: string;
  kickoffTime: string;
  isVip?: boolean;
}

export interface UpdateTipDto {
  match?: string;
  resultNotes?: string;
  league?: string;
  pick?: string;
  category?: string;
  country?: string;
  isVip?: boolean;
  odds?: number;
  reasoning?: string;
  status?: TipStatus;
  kickoffTime?: string;
}

export interface QueryTipsDto {
  /** upcoming = pending, soonest first; results = won/lost/void, newest first */
  view?: "upcoming" | "results";
  status?: TipStatus;
  page?: number;
  limit?: number;
  isVip?: boolean;
  league?: string;
  country?: string;
  startDate?: string;
  endDate?: string;
  /** team / match text search, 2-60 characters */
  search?: string;
  /** market hub key (btts, over-2-5, under-2-5, home-win, away-win, draw, correct-score); see utils/hubs.ts */
  market?: string;
  /** what `search` matches: team names (default) or team names and the league (admin list) */
  searchIn?: "teams" | "teams_league";
  /** admin only: house tips (default), tipster tips, or both; ignored for everyone else */
  source?: "house" | "tipster" | "all";
  /** admin only: pending tips whose kickoff has passed */
  needsResult?: boolean;
}

export interface PaginatedTipsResponse {
  data: Tip[];
  /**
   * OPTIONAL, not provided by the backend today. If the API ever returns locked VIP "teasers"
   * (match + league + kickoffTime, WITHOUT pick/odds/reasoning) the tips list renders them as locked cards.
   */
  teasers?: Pick<Tip, "id" | "match" | "league" | "kickoffTime" | "status">[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface TipStatistics {
  total: number;
  won: number;
  lost: number;
  pending: number;
  voided: number;
  settled: number;
  winRate: number;
  /** Flat 1-unit stake profit from settled, published house tips (absent on an older API). */
  profit?: ProfitStats;
}

export type FormResult = "won" | "lost" | "void";

/** settled = won + lost; tips = settled + void. Profit in units, ROI and win rate in %, all 2 dp. */
export interface ProfitSummary {
  tips: number;
  won: number;
  lost: number;
  void: number;
  settled: number;
  winRate: number;
  profit: number;
  roi: number;
  avgOdds: number;
  /** newest first, up to 10 */
  form: FormResult[];
}

export interface ProfitMonth {
  /** YYYY-MM (UTC) */
  month: string;
  tips: number;
  won: number;
  lost: number;
  void: number;
  settled: number;
  winRate: number;
  profit: number;
  roi: number;
}

export interface ProfitStats {
  overall: ProfitSummary;
  free: ProfitSummary;
  vip: ProfitSummary;
  /** newest first */
  months: ProfitMonth[];
}
