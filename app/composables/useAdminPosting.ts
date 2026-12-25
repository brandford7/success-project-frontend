// Admin posting tools: suggestions from our own history and the publish flow.
// - suggest(type, q): GET /admin/autocomplete; if that is missing (404) it uses recent tips, /leagues and /picks.
// - parse(text): POST /admin/tips/parse (never saves) -> drafts with errors, warnings and per-field confidence.
// - duplicateDraft(id): POST /admin/tips/:id/duplicate (kickoff cleared), falling back to GET /tips/:id.
// - history: league names, each team's usual league and the pick list, for the quick-post parser.
// - publish(drafts): POST /admin/tips/bulk with an idempotencyKey (double clicks and retries never duplicate; a replay
//   returns the first result; 409 means the same submit is still running). partial: valid tips are created and
//   rejected ones come back per row.
import type { Tip } from "~/types/tip";
import { createIdempotentSubmitter } from "~/utils/idempotency";
import { orderPickSuggestions, CANONICAL_PICKS } from "~/utils/picks";
import { toCreatePayload, splitTeams, draftFromTip, draftFromApi, teamReviewFromApi, type Side, type TeamReview, type TipDraft, type KnownPick, type DraftIssue, type DraftField } from "~/utils/tipDrafts";

export interface Suggestion { value: string; league?: string; country?: string; category?: string; count?: number }
export interface PublishResult { created: number; failed: { index: number; message: string }[]; replayed?: boolean }
export interface ServerDraft { line: string; draft: TipDraft; issues: DraftIssue[]; review: Partial<Record<Side, TeamReview>>; needsReview: boolean }

const FIELD_MAP: Record<string, DraftField> = { homeTeam: "home", awayTeam: "away", home: "home", away: "away", league: "league", country: "country", pick: "pick", category: "category", odds: "odds", kickoffTime: "kickoff", kickoff: "kickoff", isVip: "isVip", publishAt: "publishAt", match: "home" };
const LABELS: Partial<Record<DraftField, string>> = { home: "home team", away: "away team", league: "league", pick: "pick", category: "market", odds: "odds", kickoff: "kickoff" };
function toIssue(x: any, level: "error" | "warning"): DraftIssue {
  if (typeof x === "string") return { field: "line", message: x, level };
  return { field: FIELD_MAP[x?.field] ?? "line", message: String(x?.message ?? x?.error ?? x), level };
}
interface PostingHistory { leagues: string[]; teams: Map<string, { name: string; league: string; country?: string; count: number }>; picks: KnownPick[] }

export function useAdminPosting() {
  const api = useApiServices();
  const { $api } = useNuxtApp();
  const noAutocomplete = useState("admin-ac-missing", () => false);
  const history = useState<PostingHistory | null>("admin-posting-history", () => null);
  let loading: Promise<PostingHistory> | null = null;

  async function loadHistory(): Promise<PostingHistory> {
    if (history.value) return history.value;
    loading ??= (async () => {
      const h: PostingHistory = { leagues: [], teams: new Map(), picks: [] };
      const [tips, leagues, picks] = await Promise.all([
        api.tips.list({ page: 1, limit: 100 }).then((r) => r.data).catch(() => [] as Tip[]),
        $api.get<any[]>("/leagues").then((r) => r.data).catch(() => []),
        $api.get<any[]>("/picks").then((r) => r.data).catch(() => []),
      ]);
      const lg = new Set<string>();
      for (const l of leagues ?? []) if (l?.name) lg.add(String(l.name));
      for (const t of tips) {
        lg.add(t.league);
        for (const team of splitTeams(t.match) ?? []) {
          const cur = h.teams.get(team.toLowerCase());
          if (!cur) h.teams.set(team.toLowerCase(), { name: team, league: t.league, country: t.country, count: 1 });
          else if (cur.league === t.league) cur.count++;
        }
      }
      h.leagues = [...lg].sort((a, b) => a.localeCompare(b));
      h.picks = (picks ?? []).filter((p: any) => p?.name).map((p: any) => ({ name: String(p.name), category: String(p.category ?? "") }));
      for (const c of CANONICAL_PICKS) if (!h.picks.some((p) => p.name.toLowerCase() === c.name.toLowerCase())) h.picks.push(c);
      history.value = h;
      return h;
    })();
    return loading;
  }
  const teamLeague = (team: string) => { const t = history.value?.teams.get(team.trim().toLowerCase()); return t ? { league: t.league, country: t.country } : null; };

  function normalize(raw: any, type: string): Suggestion[] {
    const list: any[] = Array.isArray(raw?.items) ? raw.items : Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
    return list.map((x) => (typeof x === "string" ? { value: x } : {
      value: String(x.value ?? x.name ?? x.team ?? x.league ?? x.pick ?? ""),
      league: x.league ?? x.usualLeague ?? undefined, country: x.country ?? undefined,
      category: x.category ?? x.market ?? undefined, count: x.uses ?? x.count ?? x.usageCount ?? undefined,
    })).filter((s) => s.value && (type !== "pick" || s.value));
  }
  async function localSuggest(type: "team" | "league" | "pick", q: string, limit: number): Promise<Suggestion[]> {
    const h = await loadHistory();
    const k = q.trim().toLowerCase();
    const hit = (s: string) => !k || s.toLowerCase().includes(k);
    const rank = (s: string) => (s.toLowerCase().startsWith(k) ? 0 : 1);
    if (type === "league") return h.leagues.filter(hit).sort((a, b) => rank(a) - rank(b)).slice(0, limit).map((value) => ({ value }));
    if (type === "pick") return h.picks.filter((p) => hit(p.name) || hit(p.category)).sort((a, b) => rank(a.name) - rank(b.name)).slice(0, limit).map((p) => ({ value: p.name, category: p.category }));
    const out: Suggestion[] = [];
    for (const [key, v] of h.teams) if (hit(key)) out.push({ value: v.name, league: v.league, country: v.country, count: v.count });
    return out.sort((a, b) => rank(a.value) - rank(b.value) || (b.count ?? 0) - (a.count ?? 0)).slice(0, limit);
  }

  const cache = new Map<string, Suggestion[]>();
  async function suggest(type: "team" | "league" | "pick", q: string, limit = 8): Promise<Suggestion[]> {
    const key = `${type}:${q.trim().toLowerCase()}`;
    if (cache.has(key)) return cache.get(key)!;
    let out: Suggestion[];
    if (!noAutocomplete.value) {
      try { out = normalize(await api.adminTips.autocomplete(type, q.trim(), limit), type); }
      catch (e: any) {
        if (![404, 405].includes(e?.response?.status)) throw e;
        noAutocomplete.value = true;
        out = await localSuggest(type, q, limit);
      }
    } else out = await localSuggest(type, q, limit);
    if (type === "pick") out = orderPickSuggestions(out, q);
    cache.set(key, out);
    return out;
  }

  // --- publish ---
  let noBulk = false;
  const doneKeys = new Map<string, Set<number>>(); // fallback path: which drafts of a submission already exist
  const submitter = createIdempotentSubmitter<TipDraft[], PublishResult>(async (drafts, key) => {
    const tips = drafts.map(toCreatePayload);
    if (!noBulk) {
      try {
        const r = await api.adminTips.bulkCreate(tips, key);
        const results = Array.isArray(r.results) ? r.results : [];
        const failed = results.filter((x) => !x.ok).map((x) => ({ index: x.index, message: (x.errors ?? []).map((e: any) => (typeof e === "string" ? e : e?.message ?? String(e))).join(". ") || "Not saved" }));
        const created = typeof r.created === "number" ? r.created : Array.isArray(r.created) ? r.created.length : results.filter((x) => x.ok).length;
        return { created, failed, replayed: !!r.replayed };
      } catch (e: any) {
        if (e?.response?.status === 409) {
          const m = String(e?.response?.data?.message ?? "");
          if (/different/i.test(m)) { submitter.reset(); throw Object.assign(new Error("This batch was already submitted with different content. Start a new batch: publish again."), { newBatch: true }); }
          throw Object.assign(new Error("These tips are already being published. Wait a moment."), { alreadySubmitting: true });
        }
        if (![404, 405].includes(e?.response?.status)) throw e;
        noBulk = true;
      }
    }
    const done = doneKeys.get(key) ?? new Set<number>();
    doneKeys.set(key, done);
    const failed: PublishResult["failed"] = [];
    for (let i = 0; i < tips.length; i++) {
      if (done.has(i)) continue;
      try { await api.adminTips.create(tips[i]); done.add(i); }
      catch (e) { failed.push({ index: i, message: apiMessage(e, "Could not create this tip") }); }
    }
    return { created: done.size, failed };
  });

  // --- server parse and duplicate ---
  const noParse = useState("admin-parse-missing", () => false);
  async function parse(text: string, opts: { defaultLeague?: string; defaultIsVip?: boolean; acceptNewNames?: boolean } = {}): Promise<ServerDraft[] | null> {
    if (noParse.value || !text.trim()) return null;
    try {
      const r = await api.adminTips.parse(text, opts);
      return (r.drafts ?? []).map((d: any) => {
        const draft = draftFromApi(d.tip ?? {});
        const issues: DraftIssue[] = [...(d.errors ?? []).map((x: any) => toIssue(x, "error")), ...(d.warnings ?? []).map((x: any) => toIssue(x, "warning"))];
        for (const [f, c] of Object.entries(d.confidence ?? {})) {
          const field = FIELD_MAP[f];
          if (field && typeof c === "number" && c < 0.6 && LABELS[field] && !issues.some((i) => i.field === field)) issues.push({ field, message: `Check the ${LABELS[field]}: not sure it was read right`, level: "warning" });
        }
        return { line: String(d.line ?? "").trim(), draft, issues, review: teamReviewFromApi(d), needsReview: !!d.needsReview };
      });
    } catch (e: any) {
      if ([404, 405].includes(e?.response?.status)) noParse.value = true;
      return null;
    }
  }
  async function duplicateDraft(id: string): Promise<{ draft: TipDraft; match: string }> {
    try { const d = await api.adminTips.duplicate(id); return { draft: { ...draftFromApi(d), kickoff: "", publishAt: "" }, match: String(d?.match ?? "") }; }
    catch (e: any) {
      if (![404, 405].includes(e?.response?.status)) throw e;
      const t = await api.tips.get(id);
      return { draft: draftFromTip(t), match: t.match };
    }
  }

  return { loadHistory, history, teamLeague, suggest, parse, duplicateDraft, publish: (drafts: TipDraft[]) => submitter.submit(drafts) };
}
