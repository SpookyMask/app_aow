import { useState } from "react";
import type { Level, Personality } from "@wai/ai";
import { PLAYERS, type Player } from "@wai/engine";
import { t } from "../i18n";
import { rulesEn } from "../i18n/rules.en";
import { LESSONS } from "../lessons";
import type { Config, Seat, Session } from "../session";
import { TEXT_SIZES, type Settings } from "../settings";
import { Banner, Options, Page, playerName } from "../parts/ui";

export type Screen = "menu" | "new" | "skirmish" | "tutorial" | "rules" | "settings" | "play";
type Go = (screen: Screen) => void;

export function MainMenu({ go, saved, onContinue }: { go: Go; saved: Session | null; onContinue: () => void }) {
  const opponent = saved && PLAYERS.map((p) => saved.config.seats[p]).find((s) => s.type === "computer");
  return (
    <Page title={t("app.title")} className="menu">
      <p className="tagline">{t("app.tagline")}</p>
      <nav>
        {saved && (
          <button type="button" className="primary" onClick={onContinue}>{t("menu.continue")}
            <small>{t("menu.continueInfo", {
              season: Math.max(1, saved.state.season),
              who: opponent ? t("common.vsComputer", { level: t(`level.${opponent.level}`), personality: t(`personality.${opponent.personality}`) }) : t("common.twoPlayers"),
            })}</small>
          </button>
        )}
        <button type="button" className={saved ? "" : "primary"} onClick={() => go("new")}>{t("menu.new")}</button>
        <button type="button" onClick={() => go("tutorial")}>{t("menu.tutorial")}</button>
        <button type="button" onClick={() => go("skirmish")}>{t("menu.skirmish")}</button>
        <button type="button" onClick={() => go("rules")}>{t("menu.rules")}</button>
        <button type="button" onClick={() => go("settings")}>{t("menu.settings")}</button>
      </nav>
    </Page>
  );
}

const LEVELS: Level[] = ["student", "general", "master"];
const PERSONALITIES: Personality[] = ["patient", "bold", "deceptive"];

export function useOpponent() {
  const [opponent, setOpponent] = useState<"computer" | "human">("computer");
  const [side, setSide] = useState<Player>("A");
  const [level, setLevel] = useState<Level>("student");
  const [personality, setPersonality] = useState<Personality>("patient");
  const seats = (): Config["seats"] => {
    const human: Seat = { type: "human" };
    const other: Seat = opponent === "human" ? human : { type: "computer", level, personality };
    return side === "A" ? { A: human, B: other } : { A: other, B: human };
  };
  const form = (
    <>
      <Options label={t("new.opponent")} name="opponent" value={opponent} onChange={setOpponent}
        options={[{ value: "computer", label: t("new.computer") }, { value: "human", label: t("new.human") }]} />
      {opponent === "computer" && (
        <>
          <Options label={t("new.side")} name="side" value={side} onChange={setSide} options={PLAYERS.map((p) => ({ value: p, label: <Banner player={p} /> }))} />
          <Options label={t("new.level")} name="level" value={level} onChange={setLevel}
            options={LEVELS.map((v) => ({ value: v, label: t(`level.${v}`), info: t(`level.${v}.info`) }))} />
          <Options label={t("new.personality")} name="personality" value={personality} onChange={setPersonality}
            options={PERSONALITIES.map((v) => ({ value: v, label: t(`personality.${v}`), info: t(`personality.${v}.info`) }))} />
        </>
      )}
    </>
  );
  return { seats, form };
}

export function NewGame({ go, replaces, onStart }: { go: Go; replaces: boolean; onStart: (config: Config) => void }) {
  const { seats, form } = useOpponent();
  return (
    <Page title={t("new.title")}>
      {form}
      {replaces && <p className="quiet">{t("new.replace")}</p>}
      <div className="row">
        <button type="button" onClick={() => go("menu")}>{t("common.back")}</button>
        <button type="button" className="primary" onClick={() => onStart({ mode: "game", seats: seats() })}>{t("new.start")}</button>
      </div>
    </Page>
  );
}

export function SkirmishMenu({ go, onStart }: { go: Go; onStart: (config: Config) => void }) {
  const { seats, form } = useOpponent();
  return (
    <Page title={t("skirmish.title")}>
      <p>{t("skirmish.text")}</p>
      {form}
      <div className="row">
        <button type="button" onClick={() => go("menu")}>{t("common.back")}</button>
        <button type="button" className="primary" onClick={() => onStart({ mode: "skirmish", seats: seats() })}>{t("skirmish.start")}</button>
      </div>
    </Page>
  );
}

export function TutorialMenu({ go, onLesson }: { go: Go; onLesson: (n: number) => void }) {
  return (
    <Page title={t("tutorial.title")} className="menu">
      <p>{t("tutorial.text")}</p>
      <nav>
        {LESSONS.map((_, i) => (
          <button type="button" key={i} onClick={() => onLesson(i)}>{t("tutorial.start", { n: i + 1, name: t(`lesson.${i + 1}.name`) })}</button>
        ))}
        <button type="button" onClick={() => go("menu")}>{t("common.back")}</button>
      </nav>
    </Page>
  );
}

export function PassScreen({ player, season, onReady }: { player: Player; season: number; onReady: () => void }) {
  return (
    <Page title={t("pass.title", { player: playerName(player) })} className={`pass pass-${player}`}>
      {season > 0 && <p>{t("pass.peek", { season })}</p>}
      <p>{t("pass.text")}</p>
      <button type="button" className="primary" onClick={onReady}>{t("pass.ready", { player: playerName(player) })}</button>
    </Page>
  );
}

export function RulesScreen({ onBack }: { onBack: () => void }) {
  return (
    <Page title={t("rules.title")}>
      <button type="button" onClick={onBack}>{t("common.back")}</button>
      {rulesEn.map((s) => (
        <section key={s.title}><h2>{s.title}</h2><ul>{s.items.map((x) => <li key={x}>{x}</li>)}</ul></section>
      ))}
      <button type="button" onClick={onBack}>{t("common.back")}</button>
    </Page>
  );
}

export function SettingsScreen({ settings, onChange, onBack }: { settings: Settings; onChange: (s: Settings) => void; onBack: () => void }) {
  return (
    <Page title={t("settings.title")}>
      <Options label={t("settings.text")} name="text" value={String(settings.textSize)}
        onChange={(v) => onChange({ ...settings, textSize: Number(v) as Settings["textSize"] })}
        options={TEXT_SIZES.map((n) => ({ value: String(n), label: `${n}%` }))} />
      <label className="check"><input type="checkbox" checked={settings.reduceMotion} onChange={(e) => onChange({ ...settings, reduceMotion: e.target.checked })} />{t("settings.motion")}</label>
      <p className="quiet">{t("settings.motionInfo")}</p>
      <button type="button" onClick={onBack}>{t("common.back")}</button>
    </Page>
  );
}
