import { useEffect, useState, type ReactNode } from "react";
import {
  balance, checkListenerChange, missionCost, orderEnd, readySpies, RuleError, type Input, type Plan, type SpyReport, type View,
} from "@wai/engine";
import { judge, routes, setPath, setRecruits, startDraft, targets } from "../draft";
import { t } from "../i18n";
import { EnemyPanel } from "../parts/EnemyPanel";
import { GameMap, type MapPiece } from "../parts/GameMap";
import { ActionPanel, OrderPanel } from "../parts/OrderPanel";
import { RegionInfo } from "../parts/RegionInfo";
import { SpyPanel, type DraftMission } from "../parts/SpyPanel";
import { TopBar } from "../parts/TopBar";
import { errorText, playerName, regionName } from "../parts/ui";

type Props = {
  view: View; notes: Record<string, string>; onNote: (army: string, text: string) => void;
  onSubmit: (input: Input) => void; onMenu: () => void; hint?: ReactNode;
};

/** The map with the spy, plan, Listener and peace phases. */
export function GameScreen(props: Props) {
  const { view, notes, onNote, onSubmit, onMenu, hint } = props;
  const [region, setRegion] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [history, setHistory] = useState<Plan[]>(() => [view.phase === "listener" ? view.plan! : startDraft(view)]);
  const [part, setPart] = useState(-1);
  const [missions, setMissions] = useState<DraftMission[]>(() => Array.from({ length: readySpies(view) }, () => null));

  const { phase } = view;
  const plan = history.at(-1)!;
  const editing = phase === "plan" || phase === "listener";
  const change = (next: Plan) => setHistory([...history, next]);
  const undo = () => { if (history.length > 1) { setHistory(history.slice(0, -1)); setPart(-1); } };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !(e.target instanceof HTMLInputElement && e.target.type === "text")) {
        e.preventDefault();
        undo();
      }
      if (e.key === "Escape") setRegion(null);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  // The army whose order is being edited.
  const own = region ? plan.orders.findIndex((o, i) => o.from === region && (i === part || plan.orders[part]?.from !== region)) : -1;
  const reach = editing && own >= 0 ? targets(view, region!) : undefined;
  const enemyAt = (id: string) => view.theirs.find((a) => a.region === id);

  const select = (id: string) => {
    if (reach?.has(id)) {
      change(setPath(view, plan, own, routes(view, region!, id)[0]));
      return;
    }
    const enemy = enemyAt(id);
    if (phase === "spy" && enemy && !missions.some((m) => m?.type === "scout" && m.army === enemy.id)) {
      const free = missions.indexOf(null);
      if (free >= 0) setMissions(missions.map((m, i) => (i === free ? { type: "scout", army: enemy.id } : m)));
    }
    setPart(-1);
    setRegion(id === region ? null : id);
  };

  const pieces: MapPiece[] = [
    ...view.mine.map((a) => ({
      id: a.id, owner: a.owner, region: a.region,
      strength: editing ? plan.orders.filter((o) => o.from === a.region).reduce((n, o) => n + o.strength, 0) : a.strength,
    })),
    ...plan.recruits.filter((r) => editing && !view.mine.some((a) => a.region === r.region))
      .map((r) => ({ id: `new-${r.region}`, owner: view.player, region: r.region, strength: r.amount })),
    ...(plan.makeDecoy ? [{ id: "new-decoy", owner: view.player, region: plan.makeDecoy, strength: 0 }] : []),
    ...view.theirs.map((a) => ({ id: a.id, owner: a.owner, region: a.region, strength: null, note: notes[a.id] || undefined })),
  ];
  const verdict = editing ? judge(phase === "listener" ? { ...view, supply: view.supply + view.planCost } : view, plan) : null;
  const shown = hovered ?? region;
  const enemy = shown ? enemyAt(shown) : undefined;

  return (
    <div className="game" data-phase={phase}>
      <TopBar view={view} forecast={verdict?.forecast} onMenu={onMenu} />
      {hint}
      <main className="board">
        <div className="map-frame">
          <GameMap regions={view.regions} pieces={pieces} selected={region} targets={reach} onSelect={select} onHover={setHovered}
            arrows={editing ? plan.orders.map((o) => ({ from: o.from, path: o.path, strength: o.strength })) : []} />
        </div>
        <aside className="panel" aria-live="polite">
          {phase === "listener" && <ListenerReports reports={view.listened} />}
          {editing && region && own >= 0 && (
            <OrderPanel view={view} plan={plan} region={region} part={own} onPart={setPart} onChange={change} single={phase === "listener"} />
          )}
          {phase === "plan" && region && <ActionPanel view={view} plan={plan} region={region} onChange={change} />}
          {enemy && <EnemyPanel key={enemy.id} view={view} army={enemy.id} note={notes[enemy.id] ?? ""} onNote={(text) => onNote(enemy.id, text)} />}
          {shown ? <RegionInfo view={view} region={shown} /> : <p className="quiet">{t("region.none")}</p>}
        </aside>
      </main>
      <footer className="bottom">
        <h2>{t(`phase.${phase}`)}</h2>
        {phase === "spy" && <SpyFooter view={view} missions={missions} onChange={setMissions} onSubmit={onSubmit} />}
        {phase === "plan" && <PlanFooter view={view} plan={plan} verdict={verdict!} onChange={change} onUndo={history.length > 1 ? undo : null} onSubmit={onSubmit} />}
        {phase === "listener" && <ListenerFooter view={view} plan={plan} onUndo={history.length > 1 ? undo : null} onSubmit={onSubmit} />}
        {phase === "peace" && (
          <div className="decision">
            <p><b>{t("peace.title", { player: playerName(view.player === "A" ? "B" : "A") })}</b> {t("peace.text")}</p>
            <button type="button" onClick={() => onSubmit({ kind: "peace", accept: true })}>{t("peace.accept")}</button>
            <button type="button" className="primary" onClick={() => onSubmit({ kind: "peace", accept: false })}>{t("peace.decline")}</button>
          </div>
        )}
      </footer>
    </div>
  );
}

function SpyFooter({ view, missions, onChange, onSubmit }: {
  view: View; missions: DraftMission[]; onChange: (m: DraftMission[]) => void; onSubmit: (input: Input) => void;
}) {
  const chosen = missions.filter((m) => m !== null);
  const cost = chosen.reduce((n, m) => n + missionCost(view, m.type), 0);
  return (
    <>
      {missions.length === 0 ? <p>{t("spy.none")}</p> : <p className="quiet">{t("spy.clickHint")}</p>}
      <div className="spies">
        {missions.map((m, i) => (
          <SpyPanel key={i} number={i + 1} view={view} mission={m} onChange={(next) => onChange(missions.map((x, j) => (j === i ? next : x)))} />
        ))}
      </div>
      <div className="lock">
        <span className={cost > view.supply ? "problem" : ""}>{t("spy.cost", { n: cost, supply: view.supply })}</span>
        <button type="button" className="primary" disabled={cost > view.supply}
          onClick={() => onSubmit({ kind: "spy", missions: chosen })}>{t(chosen.length ? "spy.lock" : "spy.skip")}</button>
      </div>
    </>
  );
}

function PlanFooter({ view, plan, verdict, onChange, onUndo, onSubmit }: {
  view: View; plan: Plan; verdict: ReturnType<typeof judge>; onChange: (plan: Plan) => void; onUndo: (() => void) | null; onSubmit: (input: Input) => void;
}) {
  const chips: [string, Plan][] = [
    ...plan.recruits.map((r): [string, Plan] => [t("chip.recruit", { n: r.amount, region: regionName(r.region) }), setRecruits(plan, r.region, 0)]),
    ...plan.restore.map((id): [string, Plan] => [t("chip.restore", { region: regionName(id) }), { ...plan, restore: plan.restore.filter((x) => x !== id) }]),
    ...(plan.alliance ? [[t("chip.alliance", { n: plan.alliance.bid, region: regionName(plan.alliance.region) }), { ...plan, alliance: null }] as [string, Plan]] : []),
    ...(plan.makeDecoy ? [[t("chip.decoy", { region: regionName(plan.makeDecoy) }), { ...plan, makeDecoy: null }] as [string, Plan]] : []),
  ];
  const f = verdict.forecast;
  return (
    <>
      <div className="state-actions">
        <label className="check">
          <input type="checkbox" checked={plan.hireSpy} onChange={(e) => onChange({ ...plan, hireSpy: e.target.checked })} />
          {t("action.spy")} <small>{t("order.cost", { n: balance.costs.spy })}</small>
        </label>
        <label className="check">
          <input type="checkbox" checked={plan.offerPeace} onChange={(e) => onChange({ ...plan, offerPeace: e.target.checked })} />
          {t("action.peace")} <small>{t("action.peaceInfo")}</small>
        </label>
        {chips.map(([text, without]) => (
          <button type="button" key={text} className="chip" aria-label={t("chip.remove", { what: text })} onClick={() => onChange(without)}>{text} <span aria-hidden="true">{"\u00d7"}</span></button>
        ))}
      </div>
      <div className="lock">
        <p role="status" className={verdict.error || (f && f.left < 0) ? "problem" : ""} data-testid="verdict">
          {verdict.error ? errorText(verdict.error)
            : f!.left < 0 ? t("bottom.unpaid", { n: f!.upkeepTotal })
            : `${t("bottom.cost", { n: f!.cost, supply: view.supply })}. ${t("bottom.left", { n: f!.left })}.`}
        </p>
        <button type="button" disabled={!onUndo} onClick={() => onUndo?.()}>{t("common.undo")}</button>
        <button type="button" className="primary" disabled={!!verdict.error} onClick={() => onSubmit({ kind: "plan", plan })}>{t("bottom.lock")}</button>
      </div>
    </>
  );
}

function ListenerFooter({ view, plan, onUndo, onSubmit }: { view: View; plan: Plan; onUndo: (() => void) | null; onSubmit: (input: Input) => void }) {
  const same = (i: number) => JSON.stringify(plan.orders[i]) === JSON.stringify(view.plan!.orders[i]);
  const changed = plan.orders.map((_, i) => i).filter((i) => !same(i));
  const input: Input = { kind: "listener", change: changed.length ? { index: changed[0], order: plan.orders[changed[0]] } : null };
  let problem = changed.length > 1 ? t("listener.one") : null;
  if (!problem) {
    try {
      checkListenerChange(view, input);
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      problem = errorText(e);
    }
  }
  return (
    <div className="lock">
      <p role="status" className={problem ? "problem" : ""}>{problem ?? t("listener.text")}</p>
      <button type="button" disabled={!onUndo} onClick={() => onUndo?.()}>{t("common.undo")}</button>
      <button type="button" className="primary" disabled={problem !== null} onClick={() => onSubmit(input)}>{t(changed.length ? "listener.change" : "listener.keep")}</button>
    </div>
  );
}

function ListenerReports({ reports }: { reports: SpyReport[] }) {
  return (
    <section className="listener" data-testid="listener">
      <h2>{t("listener.title")}</h2>
      {reports.map((r, i) => r.type === "listener" && (
        <div key={i}>
          <p>{t("listener.report", { region: regionName(r.region) })}</p>
          <ul>{r.orders.map((o, j) => (
            <li key={j}>{t(`listener.order.${o.kind}`, { to: regionName(orderEnd({ from: r.region, path: o.path })) })}{o.instruction && o.instruction !== "pass" ? `, ${t(`instruction.${o.instruction}`)}` : ""}</li>
          ))}</ul>
        </div>
      ))}
    </section>
  );
}
