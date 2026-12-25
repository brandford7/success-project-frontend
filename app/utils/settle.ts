// Suggested result for a settled match from the final score and the pick (tests/settle.test.ts).
// Only full-time markets that can be decided from the score are suggested; anything else returns null and the admin
// chooses. The admin always confirms or overrides.
import { legacyPickLabel } from "./format";

export type SettleResult = "won" | "lost" | "void";
export interface Suggestion { status: SettleResult; reason: string }

export function suggestResult(pick: string, category: string, home: number, away: number, teams: [string, string] = ["", ""]): Suggestion | null {
  if (!Number.isInteger(home) || !Number.isInteger(away) || home < 0 || away < 0) return null;
  const p = (legacyPickLabel(pick) ?? pick).trim().toLowerCase(); // "1", "X", "O2.5", "GG" read as their labels
  const c = (category || "").toLowerCase();
  if (/half|1st|2nd|first|second|corner|card|booking|scorer|minute|handicap|asian/.test(`${p} ${c}`)) return null;
  // goals markets: home/away team goals count that team only
  const total = /home team/.test(c) ? home : /away team/.test(c) ? away : home + away;
  const res = home > away ? "home" : home < away ? "away" : "draw";
  const won = (ok: boolean, reason: string): Suggestion => ({ status: ok ? "won" : "lost", reason });
  const lc = (s: string) => s.toLowerCase();

  const ou = p.match(/^(over|under)\s*(\d+(?:\.\d)?)/);
  if (ou) {
    const line = Number(ou[2]);
    if (Number.isInteger(line) && total === line) return { status: "void", reason: `${total} goals on a whole line` };
    return won(ou[1] === "over" ? total > line : total < line, `${total} goals`);
  }
  if (/^(both teams to score(: ?yes)?|btts( yes)?|gg)$/.test(p)) return won(home > 0 && away > 0, home > 0 && away > 0 ? "both scored" : "a team did not score");
  if (/^(both teams not to score|both teams to score: ?no|btts no|ng)$/.test(p)) return won(!(home > 0 && away > 0), home > 0 && away > 0 ? "both scored" : "a team did not score");
  const side = (s: string): "home" | "away" | null => {
    if (/^(home( win)?|1)$/.test(s)) return "home";
    if (/^(away( win)?|2)$/.test(s)) return "away";
    const tw = s.match(/^(.+?)\s+(?:to\s+)?win$/);
    if (tw && teams[0] && lc(teams[0]) === tw[1]) return "home";
    if (tw && teams[1] && lc(teams[1]) === tw[1]) return "away";
    return null;
  };
  const one = side(p);
  if (one) return won(res === one, res === "draw" ? "draw" : `${res} win`);
  if (/^(draw|x)$/.test(p)) return won(res === "draw", res === "draw" ? "draw" : `${res} win`);
  if (/^(home or draw|1x)$/.test(p)) return won(res !== "away", res === "away" ? "away win" : res === "draw" ? "draw" : "home win");
  if (/^(draw or away|away or draw|x2)$/.test(p)) return won(res !== "home", res === "home" ? "home win" : res === "draw" ? "draw" : "away win");
  if (/^(home or away|12)$/.test(p)) return won(res !== "draw", res === "draw" ? "draw" : `${res} win`);
  const dnb = p.match(/^(home|away) \(?draw no bet\)?$/) ?? (/draw no bet|dnb/.test(c) ? p.match(/^(home|away)/) : null);
  const cs = p.match(/^(?:correct score )?(\d{1,2})-(\d{1,2})$/);
  if (cs && (/correct score/.test(c) || p.startsWith("correct score"))) return won(+cs[1] === home && +cs[2] === away, `final score ${home}-${away}`);
  if (dnb) return res === "draw" ? { status: "void", reason: "draw, stake returned" } : won(res === dnb[1], `${res} win`);
  return null;
}
