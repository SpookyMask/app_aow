import { useState } from "react";
import {
  balance, DIRECT_BEATS, DIRECTS, getRegion, INDIRECT_BEATS, INDIRECTS, other, type Direct, type Indirect, type Input, type Player, type View,
} from "@wai/engine";
import { t } from "../i18n";
import { PieceShape } from "../parts/GameMap";
import { modifiers } from "../parts/RegionInfo";
import { Banner, Options, Page, regionName } from "../parts/ui";
import type { ReactNode } from "react";

/** Gap, tactics and Observer decisions. The enemy's strength is never known here. */
export function BattleScreen({ view, onSubmit, hint }: { view: View; onSubmit: (input: Input) => void; hint?: ReactNode }) {
  const battle = view.battle!;
  const me = view.player;
  const enemy = other(me);
  const before = battle.myChoice?.withdraw === false ? battle.myChoice : null;
  const [direct, setDirect] = useState<Direct>(before?.direct ?? "press");
  const [indirect, setIndirect] = useState<Indirect>(before?.indirect ?? "reserve");
  const last = view.lastTactics[me];
  const theirLast = view.lastTactics[enemy];
  const { terrain } = getRegion(battle.region);
  const army = view.mine.find((a) => a.region === battle.region)!;
  const piece = view.theirs.find((a) => a.region === battle.region)!;
  const reports = view.reports.filter((r) => r.type === "scout" && r.army === piece.id);
  const report = reports.at(-1);

  const facts = (p: Player) => {
    const unit = p === me ? army : piece;
    return [
      unit.holding ? t("battle.holding") : t("battle.arrived"),
      unit.holding && balance.terrain[terrain] > 0 && t("battle.terrainBonus", { n: balance.terrain[terrain] }),
      unit.forced && t("battle.forced"),
      view.unity[p] <= balance.unity.shaken && t("battle.shaken"),
      battle.desperate[p] && t(battle.gaps[p] ? "battle.gapped" : "battle.desperate"),
    ].filter((x) => x !== false);
  };
  const bonus = (tactic: Direct | Indirect): number => {
    const b = balance.tactics;
    if (tactic === "flank" && terrain === "Pass") return b.flankInPass;
    if (tactic === "ambush" && terrain === "Forest") return b.ambushInForest;
    if (tactic === "fire" && view.weather === "wind") return b.fireInWind;
    return (DIRECTS as readonly string[]).includes(tactic) ? b.direct : b.indirect;
  };
  const card = (tactic: Direct | Indirect, beats: readonly string[], marked: boolean) => ({
    label: <>{t(`tactic.${tactic}`)} <span className="bonus">{t("battle.bonus", { n: Math.max(0, bonus(tactic) - (marked ? balance.tactics.repeatPenalty : 0)) })}</span></>,
    info: <>{t("battle.beats", { list: beats.map((x) => t(`tactic.${x}`)).join(", ") })}. {t(`tactic.${tactic}.info`)}.
      {marked && <em> {t("battle.marked")}.</em>}{tactic === "fire" && <em> {battle.canFire ? t("battle.fireCost") : t("battle.noFire")}</em>}</>,
  });

  const observing = view.phase === "observer";
  const directChanged = observing && direct !== before!.direct;
  const indirectChanged = observing && indirect !== before!.indirect;
  const submit = () => onSubmit(observing
    ? { kind: "observer", ...(directChanged && { direct }), ...(indirectChanged && { indirect }) }
    : { kind: "tactics", choice: { withdraw: false, direct, indirect } });

  return (
    <Page title={t("battle.title", { region: regionName(battle.region) })} wide className="battle">
      {hint}
      <div className="versus">
        {([me, enemy] as const).map((p) => (
          <section key={p} className={`side side-${p}`}>
            <svg viewBox="-26 -26 52 54" className={`piece piece-${p}`} aria-hidden="true"><PieceShape owner={p} /><text y="8">{p === me ? army.strength : "?"}</text></svg>
            <div>
              <h2><Banner player={p} /> <small>{t(p === me ? "battle.you" : "battle.enemy")}</small></h2>
              <p>{p === me ? t("army.title", { n: army.strength }) : report?.type === "scout"
                ? t(report.strength ? "report.latest" : "report.decoy", { n: report.strength, season: report.season }) : t("battle.unknown")}</p>
              <ul>{facts(p).map((f) => <li key={f}>{f}</li>)}</ul>
            </div>
          </section>
        ))}
      </div>
      <details className="quiet"><summary>{t(`terrain.${terrain}`)}. {t("battle.weather", { weather: t(`weather.${view.weather}`) })}</summary>
        <ul>{modifiers(view, battle.region).map((m) => <li key={m}>{m}</li>)}</ul></details>
      {theirLast && view.phase !== "gap" && <p>{t("battle.enemyMarked", { direct: t(`tactic.${theirLast.direct}`), indirect: t(`tactic.${theirLast.indirect}`) })}</p>}

      {view.phase === "gap" ? (
        <div className="decision">
          <h2>{t("battle.gapTitle")}</h2><p>{t("battle.gapText")}</p>
          <button type="button" onClick={() => onSubmit({ kind: "gap", open: false })}>{t("battle.gapClosed")}</button>
          <button type="button" className="primary" onClick={() => onSubmit({ kind: "gap", open: true })}>{t("battle.gapOpen")}</button>
        </div>
      ) : (
        <>
          {observing && <p className="verdict" role="status">{t("battle.observerTitle", { direct: t(`tactic.${battle.observed!}`) })}. {t("battle.observerText")}</p>}
          <div className="tactics">
            <Options label={t("battle.direct")} name="direct" value={direct} onChange={setDirect}
              options={DIRECTS.map((d) => ({ value: d, ...card(d, DIRECT_BEATS[d], last?.direct === d), disabled: indirectChanged && d !== direct }))} />
            <Options label={t("battle.indirect")} name="indirect" value={indirect} onChange={setIndirect}
              options={INDIRECTS.map((i) => ({ value: i, ...card(i, INDIRECT_BEATS[i], last?.indirect === i), disabled: (i === "fire" && !battle.canFire) || (directChanged && i !== indirect) }))} />
          </div>
          <div className="lock">
            {!observing && (battle.canWithdraw
              ? <><small>{t("battle.withdrawInfo")}</small>
                <button type="button" onClick={() => onSubmit({ kind: "tactics", choice: { withdraw: true } })}>{t("battle.withdraw", { region: regionName(battle.retreats[0]) })}</button></>
              : <small>{t("battle.noRetreat")}</small>)}
            <button type="button" className="primary" onClick={submit}>{t(observing && !directChanged && !indirectChanged ? "battle.observerKeep" : "battle.lock")}</button>
          </div>
        </>
      )}
    </Page>
  );
}
