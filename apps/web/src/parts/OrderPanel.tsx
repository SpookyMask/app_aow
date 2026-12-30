import { useState } from "react";
import {
  balance, canAllyWith, canPlaceDecoy, canRecruitIn, envoyCost, forcedMarchAllowed, minimumBid, orderEnd, recruitPrice,
  isCapital, type ArmyOrder, type Plan, type View,
} from "@wai/engine";
import { join, routes, setForage, setInstruction, setPath, setRecruits, split } from "../draft";
import { t } from "../i18n";
import { Options, regionName, Stepper } from "./ui";

export function orderText(o: Pick<ArmyOrder, "kind" | "path">): string {
  const to = o.path.length ? regionName(o.path.at(-1)!) : "";
  if (o.kind === "hold") return t("order.hold");
  if (o.kind === "march" || o.path.length === 1) return t(o.kind === "march" ? "order.march" : "order.forced", { to });
  return `${t("order.forced", { to })}, ${t("order.via", { via: regionName(o.path[0]) })}`;
}

type Edit = { view: View; plan: Plan; onChange: (plan: Plan) => void };

/** Orders for the own army in a region. */
export function OrderPanel({ view, plan, region, part, onPart, onChange, single }: Edit & {
  region: string; part: number; onPart: (index: number) => void;
  /** Only the order itself can change (Listener). */
  single?: boolean;
}) {
  const [amount, setAmount] = useState(1);
  const parts = plan.orders.map((o, index) => ({ o, index })).filter(({ o }) => o.from === region);
  const current = parts.find(({ index }) => index === part) ?? parts[0];
  if (!current) return null;
  const { o, index } = current;
  const end = orderEnd(o);
  const price = o.strength > 0 ? envoyCost(view.regions, end, view.player) : null;
  const ways = o.path.length === 2 ? routes(view, region, end) : [];
  const moved = Math.min(amount, o.strength - 1);
  return (
    <section className="orders" data-testid="orders">
      <h2>{o.strength ? t("army.title", { n: parts.reduce((n, x) => n + x.o.strength, 0) }) : t("army.decoy")}</h2>
      {parts.length > 1 && (
        <Options label={t("order.parts")} name="part" value={String(index)} onChange={(v) => onPart(Number(v))}
          options={parts.map((x) => ({ value: String(x.index), label: t("order.part", { n: x.o.strength, order: orderText(x.o) }) }))} />
      )}
      <p className="current"><b>{orderText(o)}</b> <span className="quiet">{o.kind === "forced" ? t("order.cost", { n: balance.costs.forcedMarch }) : t("order.free")}</span></p>
      <p className="quiet">{t("army.howto")} {!forcedMarchAllowed(view) && t("order.unavailable", { weather: t(`weather.${view.weather}`) })}</p>
      {o.path.length > 0 && <button type="button" onClick={() => onChange(setPath(view, plan, index, []))}>{t("order.hold")}</button>}
      {ways.length > 1 && (
        <Options label={t("order.forced", { to: regionName(end) })} name="via" value={o.path[0]}
          onChange={(via) => onChange({ ...plan, orders: plan.orders.map((x, i) => (i === index ? { ...x, path: [via, end] } : x)) })}
          options={ways.map(([via]) => ({ value: via, label: t("order.via", { via: regionName(via) }) }))} />
      )}
      {price !== null && (
        <Options label={t(o.path.length ? "order.instruction" : "order.instructionHold")} name="instruction" value={o.instruction}
          onChange={(v) => onChange(setInstruction(plan, index, v))}
          options={(["envoy", "assault", "pass"] as const).map((v) => ({
            value: v, label: t(`instruction.${v}`), info: t(`instruction.${v}.info`, { n: price }),
          }))} />
      )}
      {o.strength > 0 && !isCapital(end) && !view.regions[end].ravaged && (
        <label className="check"><input type="checkbox" checked={o.forage} onChange={(e) => onChange(setForage(plan, index, e.target.checked))} />{t("order.forage")}</label>
      )}
      {!single && o.strength > 1 && (
        <div className="row">
          <Stepper value={moved} min={1} max={o.strength - 1} onChange={setAmount} less={t("order.splitLess")} more={t("order.splitMore")} />
          <button type="button" onClick={() => { onChange(split(plan, index, moved)); onPart(index + 1); }}>{t("order.split")}</button>
        </div>
      )}
      {!single && parts.length > 1 && (
        <button type="button" onClick={() => { onChange(join(plan, region)); onPart(parts[0].index); }}>{t("order.join")}</button>
      )}
    </section>
  );
}

/** Recruit, Restore, Alliance and Make decoy, for the selected region. */
export function ActionPanel({ view, plan, region, onChange }: Edit & { region: string }) {
  const recruits = plan.recruits.find((r) => r.region === region)?.amount ?? 0;
  const { ravaged, controller } = view.regions[region];
  const bid = plan.alliance?.region === region ? plan.alliance.bid : null;
  const items = [
    canRecruitIn(view, region) && (
      <div className="row" key="recruit">
        <span>{t("action.recruit")} <small>{t("action.recruitInfo", { n: recruitPrice(view.unity[view.player]) })}</small></span>
        <Stepper value={recruits} min={0} max={balance.limits.recruitPerRegion} onChange={(n) => onChange(setRecruits(plan, region, n))}
          less={`${t("action.recruit")} \u2212`} more={`${t("action.recruit")} +`} />
      </div>
    ),
    ravaged && controller === view.player && (
      <label className="check" key="restore">
        <input type="checkbox" checked={plan.restore.includes(region)}
          onChange={(e) => onChange({ ...plan, restore: e.target.checked ? [...plan.restore, region] : plan.restore.filter((id) => id !== region) })} />
        {t("action.restore")} <small>{t("order.cost", { n: balance.costs.restore })}</small>
      </label>
    ),
    canAllyWith(view, region) && (
      <div key="alliance">
        <label className="check">
          <input type="checkbox" checked={bid !== null} onChange={(e) => onChange({ ...plan, alliance: e.target.checked ? { region, bid: minimumBid(region) } : null })} />
          {t("action.alliance")}
        </label>
        {bid !== null && (
          <div className="row"><span>{t("action.bid", { min: minimumBid(region) })}</span>
            <Stepper value={bid} min={minimumBid(region)} max={99} onChange={(n) => onChange({ ...plan, alliance: { region, bid: n } })}
              less={`${t("action.alliance")} \u2212`} more={`${t("action.alliance")} +`} /></div>
        )}
      </div>
    ),
    canPlaceDecoy(view, region) && (
      <label className="check" key="decoy">
        <input type="checkbox" checked={plan.makeDecoy === region} onChange={(e) => onChange({ ...plan, makeDecoy: e.target.checked ? region : null })} />
        {t("action.decoy")} <small>{t("order.cost", { n: balance.costs.decoy })}</small>
      </label>
    ),
  ].filter(Boolean);
  return (
    <section className="actions" data-testid="actions">
      <h3>{t("action.title")}</h3>
      {items.length ? items : <p className="quiet">{t("action.none")}</p>}
    </section>
  );
}
