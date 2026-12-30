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
  /** When the tipster posted it (server time): compare with the real kickoff. */
  postedAt: string;
  /** Last edit of pick, odds or reasoning, or null. */
  editedAt: string | null;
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
  /** A new display name waiting for admin review. */
  pendingDisplayName: string | null;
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
  pendingDisplayName: string | null;
  strikes: number;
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
  profile: OwnTipsterProfile & {
    userId: string;
    reviewedById: string | null;
    strikes: number;
    lastStrikeReason: string | null;
    lastStrikeAt: string | null;
    considerSuspending: boolean;
  };
  user: { email: string | null; emailVerifiedAt: string | null; createdAt: string } | null;
  stats: TipsterStats;
  recentTips: OwnTipsterTip[];
  profileEdits: ProfileEdit[];
}

export interface ProfileEdit {
  field: "bio" | "leagues" | "displayName" | string;
  action: "live" | "requested" | "approved" | "rejected" | string;
  oldValue: string | null;
  newValue: string | null;
  editedAt: string;
}

export interface TipsterTipEditInput {
  pick?: string;
  odds?: number;
  reasoning?: string;
}

export interface StrikeResult {
  tipId: string;
  status: "void";
  strikes: number;
  considerSuspending: boolean;
}
