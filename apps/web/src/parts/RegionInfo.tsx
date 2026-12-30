import { balance, fireAllowed, getRegion, isCapital, PLAYERS, type View } from "@wai/engine";
import { t } from "../i18n";
import { playerName, regionName } from "./ui";

/** U2: every modifier that would apply in a battle in this region. */
export function modifiers(view: View, region: string): string[] {
  const { terrain } = getRegion(region);
  const bonus = balance.terrain[terrain];
  const list = [bonus ? t("mod.hold", { n: bonus }) : t("mod.holdNone")];
  if (isCapital(region)) list.push(t("mod.capital"));
  if (fireAllowed(region, view.weather)) list.push(t(view.weather === "wind" ? "mod.fireWind" : "mod.fire"));
  else list.push(t(balance.fire.terrain.includes(terrain) ? "mod.noFireWeather" : "mod.noFireTerrain"));
  if (terrain === "Forest") list.push(t("mod.ambush", { n: balance.tactics.ambushInForest }));
  if (terrain === "Pass") list.push(t("mod.flank", { n: balance.tactics.flankInPass }));
  list.push(t("mod.forced"));
  for (const p of PLAYERS) {
    if (view.unity[p] <= balance.unity.shaken) list.push(t("mod.shaken", { player: playerName(p) }));
    const last = view.lastTactics[p];
    if (last) list.push(t("mod.repeat", { player: playerName(p), direct: t(`tactic.${last.direct}`), indirect: t(`tactic.${last.indirect}`) }));
  }
  return list;
}

export function RegionInfo({ view, region }: { view: View; region: string }) {
  const r = getRegion(region);
  const state = view.regions[region];
  return (
    <section className="region-info" data-testid="region-info">
      <h2>{regionName(region)}</h2>
      <p>{t(`terrain.${r.terrain}`)}. {t("map.value")} {r.value}, {t("map.supply").toLowerCase()} {r.supply}.</p>
      <p>{t("region.controller")}: <b>{playerName(state.controller)}</b>. {state.ravaged ? t("region.ravaged") : t("region.intact")}.</p>
      <h3>{t("region.battleHere")}</h3>
      <ul>{modifiers(view, region).map((m) => <li key={m}>{m}</li>)}</ul>
    </section>
  );
}
