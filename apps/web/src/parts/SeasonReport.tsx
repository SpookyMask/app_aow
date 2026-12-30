import { balance, other, PLAYERS, type GameEvent, type Player } from "@wai/engine";
import { signed, t } from "../i18n";
import { Banner, playerName, regionName } from "./ui";
import { resultText } from "./BattleReport";

/** One line for the "What happened" list, or null for events shown elsewhere. */
export function eventText(e: GameEvent): string | null {
  const player = "player" in e ? playerName(e.player) : "";
  const region = "region" in e && e.region ? regionName(e.region) : "";
  switch (e.type) {
    case "captured": return t(`event.captured.${e.by}`, { player, region });
    case "ravaged": return t(`event.ravaged.${e.cause}`, { region });
    case "siege": return e.count ? t("event.siege", { player, n: e.count, total: balance.siege.seasons }) : t("event.siegeEnd", { player });
    case "battle": return `${regionName(e.report.region)}: ${resultText(e.report)}`;
    case "strength": return e.cause === "battle" || e.cause === "withdraw" ? null
      : t("event.strength", { region, n: signed(e.amount), cause: t(`cause.${e.cause}`) });
    case "report":
      if (e.report.type !== "scout") return null;
      return t(e.report.strength ? "event.report.scout" : "event.report.scoutDecoy", { region: regionName(e.report.region), n: e.report.strength });
    case "restored": case "crossing": case "bounced": case "decoyRemoved": case "destroyed": case "gap": case "captureFailed":
    case "allianceFailed": case "spyReady": case "spyMissing": case "spySpent": case "peaceOffer": case "peaceDeclined": case "peaceAccepted":
      return t(`event.${e.type}`, { player, region });
    default: return null;
  }
}

type Resource = Extract<GameEvent, { type: "supply" | "unity" }>;

/** An Envoy is reserved, refunded and then paid. Leaves out each refund together with the payment it cancels. */
function withoutRefunds(changes: Resource[]): Resource[] {
  const left: Resource[] = [];
  for (const e of changes) {
    const paid = e.cause === "refund" ? left.findIndex((x) => x.region === e.region && x.amount === -e.amount) : -1;
    if (paid < 0) left.push(e);
    else left.splice(paid, 1);
  }
  return left;
}

/** U4: each change of Supply and Unity with its cause. `player` is null when both players read together. */
export function SeasonReport({ events, player }: { events: GameEvent[]; player: Player | null }) {
  const changes = (type: "supply" | "unity", p: Player) => events.filter((e): e is Resource => e.type === type && e.player === p);
  const happened = events.map(eventText).filter((x) => x !== null);
  const order = player ? [player, other(player)] : PLAYERS;
  return (
    <div className="season-report">
      {player && <Ledger title={t("season.supply")} changes={withoutRefunds(changes("supply", player))} />}
      {order.map((p) => <Ledger key={p} title={<>{t("season.unity")}: <Banner player={p} /></>} changes={changes("unity", p)} />)}
      <section className="happened">
        <h3>{t("season.events")}</h3>
        {happened.length ? <ul>{happened.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p>{t("season.nothing")}</p>}
      </section>
    </div>
  );
}

function Ledger({ title, changes }: { title: React.ReactNode; changes: Resource[] }) {
  return (
    <section>
      <h3>{title}</h3>
      {changes.length === 0 ? <p>{t("season.nothing")}</p> : (
        <table>
          <tbody>
            {changes.map((e, i) => (
              <tr key={i}>
                <td>{e.region ? t("cause.at", { cause: t(`cause.${e.cause}`), region: regionName(e.region) }) : t(`cause.${e.cause}`)}</td>
                <td>{signed(e.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><th scope="row">{t("season.total")}</th><td>{signed(changes.reduce((n, e) => n + e.amount, 0))}</td></tr></tfoot>
        </table>
      )}
    </section>
  );
}
