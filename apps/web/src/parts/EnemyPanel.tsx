import type { View } from "@wai/engine";
import { t } from "../i18n";

/** What is known about an enemy piece, and the player's own note (U5). */
export function EnemyPanel({ view, army, note, onNote }: { view: View; army: string; note: string; onNote: (text: string) => void }) {
  const reports = view.reports.filter((r) => r.type === "scout" && r.army === army).slice(-3).reverse();
  return (
    <section className="enemy" data-testid="enemy">
      <h2>{t("army.enemy")}</h2>
      {reports.length === 0 && <p className="quiet">{t("report.none")}</p>}
      <ul>{reports.map((r, i) => r.type === "scout" && (
        <li key={i}>{t(r.strength ? "report.latest" : "report.decoy", { n: r.strength, season: r.season })}</li>
      ))}</ul>
      <label>{t("note.label")}
        <input type="text" value={note} maxLength={60} placeholder={t("note.placeholder")} onChange={(e) => onNote(e.target.value)} />
      </label>
    </section>
  );
}
