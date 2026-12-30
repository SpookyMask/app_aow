import {
  balance, DIRECTS, getRegion, missionCost, REGION_IDS, type Direct, type Mission, type View,
} from "@wai/engine";
import { t } from "../i18n";
import { regionName } from "./ui";

export type DraftMission = Mission | null;
const TYPES = ["scout", "listener", "observer", "counterspy", "courier"] as const;

function startMission(view: View, type: Mission["type"] | ""): DraftMission {
  switch (type) {
    case "": return null;
    case "scout": case "listener": return view.theirs[0] ? { type, army: view.theirs[0].id } : null;
    case "observer": case "counterspy": return { type, region: view.mine[0]?.region ?? "N4" };
    case "courier": return { type, strengths: Object.fromEntries(view.mine.map((a) => [a.id, a.strength ? 0 : 5])) };
  }
}

const strengths = Array.from({ length: balance.limits.armyStrength + 1 }, (_, i) => i);

export function SpyPanel({ number, view, mission, onChange }: { number: number; view: View; mission: DraftMission; onChange: (m: DraftMission) => void }) {
  const id = `spy-${number}`;
  return (
    <fieldset className="spy" data-testid={id}>
      <legend>{t("spy.n", { n: number })}</legend>
      <label>{t("spy.mission")}
        <select value={mission?.type ?? ""} onChange={(e) => onChange(startMission(view, e.target.value as Mission["type"] | ""))}>
          <option value="">{t("spy.rest")}</option>
          {TYPES.map((type) => (
            <option key={type} value={type} disabled={(type === "scout" || type === "listener") && view.theirs.length === 0}>
              {t(`mission.${type}`)} ({missionCost(view, type)})
            </option>
          ))}
        </select>
      </label>
      {mission && <p className="quiet">{t(`mission.${mission.type}.info`)}</p>}
      {(mission?.type === "scout" || mission?.type === "listener") && (
        <label>{t("spy.target")}
          <select value={mission.army} onChange={(e) => onChange({ type: mission.type, army: e.target.value })}>
            {view.theirs.map((a) => <option key={a.id} value={a.id}>{t("spy.piece", { region: regionName(a.region) })}</option>)}
          </select>
        </label>
      )}
      {(mission?.type === "observer" || mission?.type === "counterspy") && (
        <label>{t("spy.target")}
          <select value={mission.region} onChange={(e) => onChange({ type: mission.type, region: e.target.value })}>
            {REGION_IDS.map((r) => <option key={r} value={r}>{regionName(r)}</option>)}
          </select>
        </label>
      )}
      {mission?.type === "counterspy" && (
        <>
          <StrengthSelect label={t("false.strength")} value={mission.falseStrength} random onChange={(falseStrength) => onChange({ ...mission, falseStrength })} />
          <label>{t("false.direct")}
            <select value={mission.falseDirect ?? ""} onChange={(e) => onChange({ ...mission, falseDirect: (e.target.value || undefined) as Direct | undefined })}>
              <option value="">{t("false.random")}</option>
              {DIRECTS.map((d) => <option key={d} value={d}>{t(`tactic.${d}`)}</option>)}
            </select>
          </label>
          <label>{t("false.order")}
            <select value={mission.falseOrder ? (mission.falseOrder.path[0] ?? "hold") : ""}
              onChange={(e) => onChange({ ...mission, falseOrder: !e.target.value ? undefined
                : e.target.value === "hold" ? { kind: "hold", path: [], instruction: "pass" } : { kind: "march", path: [e.target.value], instruction: "pass" } })}>
              <option value="">{t("false.random")}</option>
              <option value="hold">{t("false.hold")}</option>
              {getRegion(mission.region).links.map((r) => <option key={r} value={r}>{t("false.march", { to: regionName(r) })}</option>)}
            </select>
          </label>
        </>
      )}
      {mission?.type === "courier" && (
        <div className="courier"><span>{t("false.yours")}</span>
          {view.mine.map((a) => (
            <StrengthSelect key={a.id} label={regionName(a.region)} value={mission.strengths[a.id]}
              onChange={(n) => onChange({ ...mission, strengths: { ...mission.strengths, [a.id]: n ?? 0 } })} />
          ))}
        </div>
      )}
    </fieldset>
  );
}

function StrengthSelect({ label, value, random, onChange }: { label: string; value: number | undefined; random?: boolean; onChange: (n: number | undefined) => void }) {
  return (
    <label>{label}
      <select value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}>
        {random && <option value="">{t("false.random")}</option>}
        {strengths.map((n) => <option key={n} value={n}>{n === 0 ? `0 (${t("army.decoy")})` : n}</option>)}
      </select>
    </label>
  );
}
