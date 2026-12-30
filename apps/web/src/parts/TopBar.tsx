import { useState } from "react";
import { balance, PLAYERS, scoreOf, seasonName, type Forecast, type View } from "@wai/engine";
import { t } from "../i18n";
import { RulesDialog } from "./Rules";
import { Banner, playerName } from "./ui";

export function TopBar({ view, forecast, onMenu }: { view: View; forecast?: Forecast | null; onMenu: () => void }) {
  const [rules, setRules] = useState(false);
  return (
    <header className="topbar">
      <div className="season">
        <b>{t(`season.${seasonName(view.season)}`)}</b>
        <span>{t("season.number", { n: view.season, total: balance.seasons })}</span>
      </div>
      <div className="weather"><b>{t(`weather.${view.weather}`)}</b><span>{t(`weather.${view.weather}.info`)}</span></div>
      {PLAYERS.map((p) => (
        <div key={p} className={`unity unity-${p}`}>
          <Banner player={p} />
          <span className="unity-track" aria-hidden="true">
            {Array.from({ length: balance.unity.max }, (_, i) => <i key={i} className={i < view.unity[p] ? "on" : ""} />)}
          </span>
          <span>{t("top.unity")} <b data-unity={p}>{view.unity[p]}</b>{view.unity[p] <= balance.unity.shaken && <em> {t("top.shaken")}</em>}
            {" "}<small>{t("top.score")} {scoreOf(view.regions, view.unity[p], p).total}</small></span>
          {view.siegeSeasons[p] > 0 && <em>{t("top.siege", { player: playerName(p), n: view.siegeSeasons[p], total: balance.siege.seasons })}</em>}
        </div>
      ))}
      <div className="supply">
        <span>{t("top.supply")} <b data-supply>{view.supply}</b></span>
        {forecast && <span>{t("top.forecast", { income: forecast.income, upkeep: forecast.upkeepTotal })}</span>}
        <span>{t("top.initiative", { player: playerName(view.initiative) })}</span>
      </div>
      <button type="button" className="plain" onClick={() => setRules(true)}>{t("menu.rules")}</button>
      {/* A dialog keeps the unlocked orders, which leaving for the menu would discard. */}
      {rules && <RulesDialog onClose={() => setRules(false)} />}
      <button type="button" className="plain" onClick={onMenu}>{t("common.menu")}</button>
    </header>
  );
}
