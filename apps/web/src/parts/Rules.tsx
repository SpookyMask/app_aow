import { useEffect, useRef } from "react";
import { t } from "../i18n";
import { rulesEn } from "../i18n/rules.en";
import { Page } from "./ui";

export function RulesScreen({ onBack, inDialog = false }: { onBack: () => void; inDialog?: boolean }) {
  return (
    <Page title={t("rules.title")} focus={!inDialog}>
      <button type="button" onClick={onBack}>{t("common.back")}</button>
      {rulesEn.map((s) => (
        <section key={s.title}><h2>{s.title}</h2><ul>{s.items.map((x) => <li key={x}>{x}</li>)}</ul></section>
      ))}
      <button type="button" onClick={onBack}>{t("common.back")}</button>
    </Page>
  );
}

/** The rules over the current screen. In the page only while open, so there is never a second hidden heading. */
export function RulesDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={dialog} className="rules" aria-label={t("rules.title")} onClose={onClose}>
      <RulesScreen inDialog onBack={() => dialog.current?.close()} />
    </dialog>
  );
}
