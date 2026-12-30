import type { BattleReport as Report, Choice, Player } from "@wai/engine";
import { DIRECT_BEATS, getRegion, INDIRECT_BEATS, other, PLAYERS } from "@wai/engine";
import { signed, t } from "../i18n";
import { Banner, playerName, regionName } from "./ui";

export function resultText(r: Report): string {
  if (r.winner) {
    const player = playerName(r.winner);
    if (r.decidedBy === "holding") return t("result.holdingTie", { player });
    if (r.decidedBy === "initiative") return t("result.initiativeTie", { player });
    return t("result.won", { player, n: r.margin! });
  }
  const gone = PLAYERS.filter((p) => r.sides[p].choice.withdraw);
  return gone.length === 2 ? t("result.withdrawBoth") : t("result.withdrawOne", { player: playerName(gone[0]) });
}

const tactics = (c: Choice) => (c.withdraw ? null : c);

/** U3: the whole calculation, line by line. */
export function BattleReport({ report }: { report: Report }) {
  const { sides, region } = report;
  const lineText = (p: Player, key: string) => {
    const mine = tactics(sides[p].choice);
    const theirs = tactics(sides[other(p)].choice);
    if ((key === "direct" || key === "indirect") && mine && theirs) {
      return t(`result.line.${key}`, { mine: t(`tactic.${mine[key]}`), theirs: t(`tactic.${theirs[key]}`) });
    }
    return t(`result.line.${key}`, { terrain: t(`terrain.${getRegion(region).terrain}`) });
  };
  const [a, b] = [tactics(sides.A.choice), tactics(sides.B.choice)];
  const ties = a && b ? [
    a.direct === b.direct && t("result.sameTactic", { tactic: t(`tactic.${a.direct}`) }),
    a.indirect === b.indirect && t("result.sameTactic", { tactic: t(`tactic.${a.indirect}`) }),
  ].filter(Boolean) : [];
  const beats = [a && b && !DIRECT_BEATS[a.direct].includes(b.direct) && !DIRECT_BEATS[b.direct].includes(a.direct),
    a && b && !INDIRECT_BEATS[a.indirect].includes(b.indirect) && !INDIRECT_BEATS[b.indirect].includes(a.indirect)];

  return (
    <div className="battle-report">
      <p className="verdict" role="status">{resultText(report)}</p>
      <div className="sides">
        {PLAYERS.map((p) => {
          const s = sides[p];
          return (
            <section key={p} className={`side side-${p} ${report.winner === p ? "winner" : ""}`} data-side={p}>
              <h3><Banner player={p} /></h3>
              <p className="chose">{s.choice.withdraw ? t("tactic.withdraw")
                : t("result.chose", { direct: t(`tactic.${s.choice.direct}`), indirect: t(`tactic.${s.choice.indirect}`) })}</p>
              {s.lines.length > 0 && (
                <table>
                  <tbody>
                    {s.lines.map((l) => (
                      <tr key={l.key}><td>{lineText(p, l.key)}</td><td>{l.key === "strength" ? l.value : signed(l.value)}</td></tr>
                    ))}
                  </tbody>
                  <tfoot><tr><th scope="row">{t("result.power")}</th><td data-power>{s.power}</td></tr></tfoot>
                </table>
              )}
              <ul className="after">
                <li>{s.strengthBefore === null ? t("result.hidden") : s.strengthAfter === 0 ? t("result.destroyed")
                  : t("result.strength", { before: s.strengthBefore, after: s.strengthAfter! })}</li>
                <li>{s.unityChange ? t("result.unity", { n: signed(s.unityChange) }) : t("result.unityNone")}</li>
                {s.retreatedTo && <li>{t("result.retreat", { region: regionName(s.retreatedTo) })}</li>}
              </ul>
            </section>
          );
        })}
      </div>
      {ties.length > 0 && beats.some(Boolean) && <p className="quiet">{ties.join(". ")}.</p>}
    </div>
  );
}
