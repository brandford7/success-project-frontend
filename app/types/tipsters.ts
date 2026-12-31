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
  /** fewer than 20 settled tips: not ranked yet */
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
  /** Last reasoning edit by the tipster, or null. */
  editedAt: string | null;
  /** When an admin set the odds to the real price, or null. */
  oddsCorrectedAt: string | null;
  /** An admin hid the reasoning: reasoning is null and old reasoning text is left out of the log. */
  reasoningHidden?: boolean;
  /** Every change after posting, oldest first. */
  edits: TipEditEntry[];
}

export interface TipEditEntry {
  by: "tipster" | "admin";
  field: string;
  from: unknown;
  to: unknown;
  at: string;
  /** admin drawer only: the admin's email and the reason */
  adminName?: string | null;
  reason?: string | null;
}

export interface OwnTipsterTip extends TipsterTip {
  locksAt: string;
  locked: boolean;
  /** End of the withdraw window (10 minutes after posting, never after the lock). */
  withdrawableUntil: string;
  /** Admin view only: when the tipster withdrew it. */
  withdrawnAt?: string | null;
  /** Admin drawer only: the reasoning an admin hid. */
  hiddenReasoning?: string | null;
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
  tipster: { handle: string; displayName: string; bio: string; leagues: string[]; memberSince: string | null; withdrawnCount: number };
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
  /** A new bio waiting for admin review. */
  pendingBio: string | null;
  /** New leagues waiting for admin review. */
  pendingLeagues: string[] | null;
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
  pendingBio: string | null;
  pendingLeagues: string[] | null;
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
    withdrawnCount: number;
  };
  user: { email: string | null; emailVerifiedAt: string | null; createdAt: string } | null;
  stats: TipsterStats;
  recentTips: OwnTipsterTip[];
  profileEdits: ProfileEdit[];
  /** two or more live tips at the identical kickoff */
  sameKickoff: { kickoffTime: string; lastKickoffTime: string; count: number; matches: string[] }[];
}

export interface ProfileEdit {
  field: "bio" | "leagues" | "displayName" | string;
  action: "live" | "requested" | "approved" | "rejected" | string;
  oldValue: string | null;
  newValue: string | null;
  editedAt: string;
  /** admin drawer only: who decided */
  adminName?: string | null;
}

export interface TipsterTipEditInput {
  reasoning?: string;
}

export interface SettleCheck {
  tipId: string;
  postedAt: string;
  tipsterKickoff: string;
  flagged: boolean;
  flags: SettleFlag[];
}

export interface SettleFlag {
  kind: "kickoff-differs" | "posted-near-kickoff" | "same-kickoff";
  source: "house" | "tipster" | "own";
  kickoffTime: string;
  /** same-kickoff only: how many live tips share the kickoff */
  count?: number;
}

export interface OddsCorrection {
  tipId: string;
  odds: number;
  previousOdds: number;
  oddsCorrectedAt: string;
}

export interface StrikeResult {
  tipId: string;
  status: "void";
  strikes: number;
  considerSuspending: boolean;
}
