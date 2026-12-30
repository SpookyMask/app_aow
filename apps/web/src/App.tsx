import { useEffect, useReducer, useState } from "react";
import { createSkirmish, type Player } from "@wai/engine";
import { LESSONS } from "./lessons";
import { MainMenu, NewGame, SettingsScreen, SkirmishMenu, TutorialMenu, type Screen } from "./screens/Menus";
import { RulesScreen } from "./parts/Rules";
import { Play } from "./screens/Play";
import { newGame, newSession, reduce, restore, store, type Config, type Session } from "./session";
import { applySettings, loadSettings } from "./settings";
import { randomSkirmish } from "./skirmishes";
import { useComputer } from "./useComputer";

/** A fixed seed can be given as ?seed=5, for tests and for sharing a situation. */
function newSeed(): number {
  const fixed = Number(new URLSearchParams(location.search).get("seed"));
  return fixed || Math.floor(Math.random() * 2 ** 31);
}

export function App() {
  const [session, dispatch] = useReducer(reduce, null, restore);
  const [screen, setScreen] = useState<Screen>("menu");
  const [settings, setSettings] = useState(loadSettings);
  /** Skirmishes won before the current one. */
  const [earlier, setEarlier] = useState<Record<Player, number>>({ A: 0, B: 0 });
  const winner = session?.config.mode === "skirmish" ? session.log.find((e) => e.type === "battle")?.report.winner : null;
  const tally = winner ? { ...earlier, [winner]: earlier[winner] + 1 } : earlier;

  useEffect(() => applySettings(settings), [settings]);
  useEffect(() => store(session), [session]);
  // Braces matter: scrollTo returns a promise in new browsers, and React would take it for a cleanup function.
  useEffect(() => { window.scrollTo(0, 0); }, [screen, session?.save.inputs.length, session?.active]);
  useComputer(screen === "play" ? session : null, dispatch);

  const open = (next: Session) => {
    dispatch({ type: "open", session: next });
    setScreen("play");
  };
  const skirmish = (config: Config) => {
    const seed = newSeed();
    open(newSession(config, createSkirmish(seed, randomSkirmish(seed))));
  };
  const lesson = (n: number) => open(newSession(
    { mode: "tutorial", lesson: n, seats: { A: { type: "human" }, B: { type: "script", inputs: LESSONS[n].script ?? {} } } },
    LESSONS[n].start(),
  ));
  /** Leaving a lesson or skirmish brings back the saved game, if there is one. */
  const menu = () => {
    if (session && (session.config.mode !== "game" || session.state.phase === "over")) dispatch({ type: "open", session: restore() });
    setScreen("menu");
  };

  const saved = session?.config.mode === "game" && session.state.phase !== "over" ? session : null;
  switch (screen) {
    case "menu": return <MainMenu go={setScreen} saved={saved} onContinue={() => setScreen("play")} />;
    case "new": return <NewGame go={setScreen} replaces={saved !== null} onStart={(config) => open(newGame(config, newSeed()))} />;
    case "skirmish": return <SkirmishMenu go={setScreen} onStart={(config) => { setEarlier({ A: 0, B: 0 }); skirmish(config); }} />;
    case "tutorial": return <TutorialMenu go={setScreen} onLesson={lesson} />;
    case "rules": return <RulesScreen onBack={() => setScreen("menu")} />;
    case "settings": return <SettingsScreen settings={settings} onChange={setSettings} onBack={() => setScreen("menu")} />;
    case "play":
      if (!session) return null;
      return <Play session={session} dispatch={dispatch} onMenu={menu} onLesson={lesson} tally={tally}
        onAgain={() => {
          if (session.config.mode !== "skirmish") return setScreen("new");
          setEarlier(tally);
          skirmish(session.config);
        }} />;
  }
}
