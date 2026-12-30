import { useState } from "react";
import { balance, checkSetup, DEFAULT_SETUP, homeRegions, RuleError, type SetupInput, type View } from "@wai/engine";
import { t } from "../i18n";
import { GameMap } from "../parts/GameMap";
import { Banner, errorText, Page, playerName, regionName, Stepper } from "../parts/ui";

export function SetupScreen({ view, onSubmit }: { view: View; onSubmit: (input: SetupInput) => void }) {
  const [input, setInput] = useState<SetupInput>(DEFAULT_SETUP[view.player]);
  const home = homeRegions(view.player);
  const { start } = balance;
  const left = start.strength - Object.values(input.armies).reduce((a, b) => a + b, 0);
  let error: string | null = null;
  try {
    checkSetup(view, input);
  } catch (e) {
    if (!(e instanceof RuleError)) throw e;
    error = errorText(e);
  }
  const place = (region: string, n: number) => {
    const armies = { ...input.armies, [region]: n };
    if (n === 0) delete armies[region];
    setInput({ ...input, armies });
  };
  const pieces = home.filter((id) => input.armies[id] || input.decoy === id)
    .map((id) => ({ id, owner: view.player, region: id, strength: input.armies[id] ?? 0 }));
  return (
    <Page title={t("setup.title", { player: playerName(view.player) })} wide>
      <p>{t("setup.text", { total: start.strength, min: start.minRegions, max: Math.min(start.maxRegions, home.length - 1), perRegion: start.maxPerRegion })}</p>
      <div className="setup-layout">
        <GameMap regions={view.regions} pieces={pieces} />
        <div className="panel">
          <h2><Banner player={view.player} /></h2>
          {home.map((id) => (
            <div className="setup-row" key={id} data-setup={id}>
              <span>{regionName(id)}</span>
              <Stepper value={input.armies[id] ?? 0} min={0} max={Math.min(start.maxPerRegion, (input.armies[id] ?? 0) + Math.max(0, left))}
                onChange={(n) => place(id, n)} less={t("setup.less", { region: regionName(id) })} more={t("setup.more", { region: regionName(id) })} />
              <label className="check"><input type="radio" name="decoy" checked={input.decoy === id} onChange={() => setInput({ ...input, decoy: id })} />{t("setup.decoy")}</label>
            </div>
          ))}
          <p>{t("setup.left", { n: left })}</p>
          <p className="problem" role="status">{error}</p>
          <div className="row">
            <button type="button" onClick={() => setInput(DEFAULT_SETUP[view.player])}>{t("setup.default")}</button>
            <button type="button" className="primary" disabled={error !== null} onClick={() => onSubmit(input)}>{t("setup.lock")}</button>
          </div>
        </div>
      </div>
    </Page>
  );
}
