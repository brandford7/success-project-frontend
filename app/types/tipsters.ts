import type { TipStatus } from "./tip";

export type TipsterStatus = "pending" | "active" | "rejected" | "suspended";
export type FormLetter = "W" | "L" | "V";
export type TipsterSort = "profit" | "winRate" | "tips";

/** Level-stake record (1 unit per tip), as computed by the API. */
export interface TipsterStats {
  total: number;
  pending: number;
  won: number;
  lost: number;
  void: number;
  /** won + lost (void excluded) */
  settled: number;
  /** % of settled; null with nothing settled */
  winRate: number | null;
  /** units */
  profit: number;
  staked: number;
  /** % of staked; null with nothing settled */
  roi: number | null;
  avgOdds: number | null;
  /** last 10 results, newest first */
  form: FormLetter[];
  streak: { type: "W" | "L"; count: number } | null;
  /** fewer than 10 settled tips */
  isNew: boolean;
}

export interface TipsterTip {
  id: string;
  match: string;
  league: string;
  category: string;
  pick: string;
  odds: number;
  reasoning: string | null;
  kickoffTime: string;
  status: TipStatus | "pending" | "won" | "lost" | "void";
  homeScore: number | null;
  awayScore: number | null;
  resultNotes: string | null;
  isVip: false;
}

export interface OwnTipsterTip extends TipsterTip {
  locksAt: string;
  locked: boolean;
}

export interface TipsterListItem {
  handle: string;
  displayName: string;
  leagues: string[];
  memberSince: string | null;
  rank: number | null;
  stats: TipsterStats;
}

export interface Paged<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface PublicTipsterProfile {
  tipster: { handle: string; displayName: string; bio: string; leagues: string[]; memberSince: string | null };
  stats: TipsterStats;
  upcoming: TipsterTip[];
  history: Paged<TipsterTip>;
}

export interface OwnTipsterProfile {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  leagues: string[];
  status: TipsterStatus;
  appliedAt: string;
  reviewedAt: string | null;
  approvedAt: string | null;
  rejectionReason: string | null;
  suspendedReason: string | null;
}

export interface MyTipster {
  profile: OwnTipsterProfile | null;
  emailVerified: boolean;
  stats?: TipsterStats | null;
  postedToday?: number;
  dailyCap: number;
}

export interface TipsterApplication {
  handle: string;
  displayName: string;
  bio?: string;
  leagues?: string[];
}

export interface TipsterTipInput {
  match: string;
  league: string;
  kickoffTime: string;
  category: string;
  pick: string;
  odds: number;
  reasoning?: string;
}

export interface AdminTipsterRow {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  leagues: string[];
  status: TipsterStatus;
  appliedAt: string;
  reviewedAt: string | null;
  approvedAt: string | null;
  rejectionReason: string | null;
  suspendedReason: string | null;
  userId: string;
  email: string | null;
  emailVerifiedAt: string | null;
  tipCount: number;
  awaitingResult: number;
}

export interface AdminTipsterList extends Paged<AdminTipsterRow> {
  counts: Record<TipsterStatus, number>;
}

export interface AdminTipsterDetail {
  profile: OwnTipsterProfile & { userId: string; reviewedById: string | null };
  user: { email: string | null; emailVerifiedAt: string | null; createdAt: string } | null;
  stats: TipsterStats;
  recentTips: OwnTipsterTip[];
}
