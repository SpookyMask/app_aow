import type { Dispatch, ReactNode } from "react";
import { getRegion, other, PLAYERS, viewFor, type GameEvent, type GameResult, type Input, type Player, type View } from "@wai/engine";
import { t } from "../i18n";
import { LESSONS, lessonResult, lessonStep } from "../lessons";
import { BattleReport } from "../parts/BattleReport";
import { GameMap } from "../parts/GameMap";
import { SeasonReport } from "../parts/SeasonReport";
import { Banner, Page, playerName, regionName } from "../parts/ui";
import { humans, logFor, nextNews, publicLog, turnOf, type Action, type News, type Session } from "../session";
import { BattleScreen } from "./BattleScreen";
import { GameScreen } from "./GameScreen";
import { PassScreen } from "./Menus";
import { SetupScreen } from "./SetupScreen";

type Props = {
  session: Session; dispatch: Dispatch<Action>; onMenu: () => void;
  onAgain: () => void; onLesson: (n: number) => void; tally: Record<Player, number>;
};

/** Chooses what the person at the screen sees now. */
export function Play({ session: s, dispatch, onMenu, onAgain, onLesson, tally }: Props) {
  const people = humans(s.config);
  const over = s.state.phase === "over";
  const step = s.save.inputs.length;
  const player = turnOf(s);
  const reader = people.length === 1 ? people[0] : player;

  // At the end, two people read together, so they only see what both may know.
  if (over && people.length === 2) {
    if (s.config.mode === "skirmish") return <SkirmishEnd s={s} events={publicLog(s)} onAgain={onAgain} onMenu={onMenu} tally={tally} />;
    return <FinalScreen s={s} reader={null} onMenu={onMenu} onAgain={onAgain} />;
  }
  if (people.length === 2 && player && s.active !== player) {
    return <PassScreen key={`pass-${step}-${player}`} player={player} season={s.state.season} onReady={() => dispatch({ type: "ready", player })} />;
  }
  if (reader) {
    const item = nextNews(s, reader);
    if (item && !(s.config.mode === "skirmish" && over)) {
      return <NewsScreen key={`news-${reader}-${item.upTo}`} news={item.news} events={logFor(s, reader)} player={reader}
        onNext={() => dispatch({ type: "read", player: reader, upTo: item.upTo })} />;
    }
  }
  if (s.config.mode === "tutorial" && lessonResult(s) !== "running") return <LessonEnd s={s} onMenu={onMenu} onLesson={onLesson} />;
  if (over) {
    return s.config.mode === "skirmish"
      ? <SkirmishEnd s={s} events={logFor(s, people[0])} onAgain={onAgain} onMenu={onMenu} tally={tally} />
      : <FinalScreen s={s} reader={people[0]} onMenu={onMenu} onAgain={onAgain} />;
  }
  if (!player) {
    return <Page key="wait" title={t("wait.title")} className="wait"><p className="dots" aria-hidden="true"><i /><i /><i /></p></Page>;
  }

  const view = viewFor(s.state, player);
  const submit = (input: Input) => dispatch({ type: "submit", player, input, id: s.id, step });
  const key = `${s.id}-${step}-${player}`;
  const hint = s.config.mode === "tutorial" ? <Hint s={s} /> : null;
  switch (view.phase) {
    case "setup":
      return <SetupScreen key={key} view={view} onSubmit={submit} />;
    case "gap": case "tactics": case "observer":
      return <BattleScreen key={key} view={view} onSubmit={submit} hint={hint} />;
    case "spy":
      if (s.config.mode === "skirmish") return <SkirmishSpy key={key} view={view} onSubmit={submit} />;
  }
  return <GameScreen key={key} view={view} onSubmit={submit} onMenu={onMenu} hint={hint} notes={s.notes[player]}
    onNote={(army, text) => dispatch({ type: "note", player, army, text })} />;
}

function NewsScreen({ news, events, player, onNext }: { news: News; events: GameEvent[]; player: Player; onNext: () => void }) {
  const battle = news.type === "battle";
  return (
    <Page wide title={battle ? t("result.title", { region: regionName(news.event.report.region) }) : t("season.report", { n: news.season })}>
      {battle ? <BattleReport report={news.event.report} />
        : <SeasonReport events={events.filter((e) => e.season === news.season)} player={player} />}
      <div className="lock"><button type="button" className="primary" onClick={onNext}>{t("common.next")}</button></div>
    </Page>
  );
}

function FinalScreen({ s, reader, onMenu, onAgain }: { s: Session; reader: Player | null; onMenu: () => void; onAgain: () => void }) {
  const result = s.state.result!;
  const season = s.state.season;
  return (
    <Page wide title={result.winner === "draw" ? t("over.draw") : t("over.win", { player: playerName(result.winner) })} className="final">
      <p className="verdict">{t(`over.reason.${result.reason}`)}</p>
      <ScoreTable result={result} />
      <div className="map-frame small"><GameMap regions={s.state.regions}
        pieces={s.state.armies.map((a) => ({ id: a.id, owner: a.owner, region: a.region, strength: a.strength }))} /></div>
      {!reader && <><h2>{t("season.report", { n: season })}</h2><SeasonReport events={publicLog(s).filter((e) => e.season === season)} player={null} /></>}
      <div className="row">
        <button type="button" onClick={onMenu}>{t("common.menu")}</button>
        <button type="button" className="primary" onClick={onAgain}>{t("over.again")}</button>
      </div>
    </Page>
  );
}

function ScoreTable({ result }: { result: GameResult }) {
  return (
    <table className="score">
      <thead><tr><td />{PLAYERS.map((p) => <th key={p} scope="col"><Banner player={p} /></th>)}</tr></thead>
      <tbody>
        <tr><th scope="row">{t("over.land")}</th>{PLAYERS.map((p) => <td key={p}>{result.scores[p].regions}</td>)}</tr>
        <tr><th scope="row">{t("over.unity")}</th>{PLAYERS.map((p) => <td key={p}>{result.scores[p].unity}</td>)}</tr>
        <tr className="total"><th scope="row">{t("over.total")}</th>{PLAYERS.map((p) => <td key={p} data-score={p}>{result.scores[p].total}</td>)}</tr>
      </tbody>
    </table>
  );
}

// ---- Skirmish ----

function situation(view: View): string {
  const region = view.battles[0];
  const terrain = t(`terrain.${getRegion(region).terrain}`);
  const weather = t(`weather.${view.weather}`);
  const units = [view.mine[0], view.theirs[0]];
  const holder = units.find((u) => u.holding);
  if (!holder) return t("skirmish.open", { region: regionName(region), terrain, weather });
  const attacker = other(holder.owner);
  return t("skirmish.situation", {
    holder: playerName(holder.owner), attacker: playerName(attacker), region: regionName(region), terrain, weather,
    from: view.mine[0].owner === attacker ? regionName(view.mine[0].entries[0]) : playerName(attacker),
  });
}

function SkirmishSpy({ view, onSubmit }: { view: View; onSubmit: (input: Input) => void }) {
  return (
    <Page title={t("skirmish.spyTitle")}>
      <p>{situation(view)}</p>
      <p><Banner player={view.player} /> {t("skirmish.yours", { n: view.mine[0].strength })}</p>
      <p className="quiet">{t("skirmish.spyText")}</p>
      <div className="row">
        <button type="button" onClick={() => onSubmit({ kind: "spy", missions: [] })}>{t("skirmish.noScout")}</button>
        <button type="button" className="primary" onClick={() => onSubmit({ kind: "spy", missions: [{ type: "scout", army: view.theirs[0].id }] })}>{t("skirmish.scout")}</button>
      </div>
    </Page>
  );
}

function SkirmishEnd({ s, events, onAgain, onMenu, tally }: { s: Session; events: GameEvent[]; onAgain: () => void; onMenu: () => void; tally: Record<Player, number> }) {
  const reports = events.filter((e) => e.type === "battle");
  const shown = reports[0] ?? s.log.find((e) => e.type === "battle");
  return (
    <Page wide title={shown?.type === "battle" ? t("result.title", { region: regionName(shown.report.region) }) : t("skirmish.title")}>
      {shown?.type === "battle" && <BattleReport report={shown.report} />}
      <p>{t("skirmish.tally", { a: tally.A, b: tally.B })}</p>
      <div className="lock">
        <button type="button" onClick={onMenu}>{t("common.menu")}</button>
        <button type="button" className="primary" onClick={onAgain}>{t("skirmish.new")}</button>
      </div>
    </Page>
  );
}

// ---- Tutorial ----

function Hint({ s }: { s: Session }): ReactNode {
  const n = s.config.lesson! + 1;
  const step = lessonStep(s);
  const { steps } = LESSONS[n - 1];
  if (step >= steps) return null;
  return (
    <div className="hint" role="note" data-testid="hint">
      <b>{t("tutorial.step", { n, i: step + 1, total: steps })}</b> <span>{t(`lesson.${n}.${step}`)}</span>
    </div>
  );
}

function LessonEnd({ s, onMenu, onLesson }: { s: Session; onMenu: () => void; onLesson: (n: number) => void }) {
  const n = s.config.lesson!;
  const done = lessonResult(s) === "done";
  const last = n === LESSONS.length - 1;
  return (
    <Page title={done ? t("tutorial.done") : t("lesson.end")}>
      <p>{done ? t(`lesson.${n + 1}.done`) : t("tutorial.failed")}</p>
      {done && last && <p>{t("tutorial.finished")}</p>}
      <div className="row">
        <button type="button" onClick={onMenu}>{t("common.menu")}</button>
        {(!done || last) && <button type="button" className={done ? "" : "primary"} onClick={() => onLesson(n)}>{t("tutorial.retry")}</button>}
        {done && !last && <button type="button" className="primary" onClick={() => onLesson(n + 1)}>{t("tutorial.nextLesson")}</button>}
      </div>
    </Page>
  );
}
