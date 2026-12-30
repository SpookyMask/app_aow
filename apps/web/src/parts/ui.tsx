import { useEffect, useRef, type ReactNode } from "react";
import type { Player, RuleError } from "@wai/engine";
import { t } from "../i18n";

export const playerName = (p: Player | null) => t(`player.${p ?? "none"}`);
export const regionName = (id: string) => t(`region.${id}`);

/** A player's name with a square or round mark, so colour is never the only sign. */
export const Banner = ({ player }: { player: Player }) => (
  <span className={`banner banner-${player}`}><i aria-hidden="true" />{playerName(player)}</span>
);

export function errorText(error: RuleError): string {
  const detail = { ...error.detail };
  if (typeof detail.region === "string" && detail.region) detail.region = regionName(detail.region);
  return t(`error.${error.code}`, detail);
}

/** A full page with a heading that takes the focus, so keyboard and screen reader users start there. */
export function Page({ title, children, wide, focus = true, className = "" }: { title: ReactNode; children: ReactNode; wide?: boolean; focus?: boolean; className?: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (focus) heading.current?.focus(); }, [focus]);
  return (
    <main className={`page ${wide ? "wide" : ""} ${className}`}>
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      {children}
    </main>
  );
}

export function Options<T extends string>({ label, name, value, options, onChange }: {
  label: string; name: string; value: T; onChange: (value: T) => void;
  options: { value: T; label: ReactNode; info?: ReactNode; disabled?: boolean }[];
}) {
  return (
    <fieldset className="options">
      <legend>{label}</legend>
      {options.map((o) => (
        <label key={o.value} className={`option ${value === o.value ? "chosen" : ""} ${o.disabled ? "off" : ""}`}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} />
          <span><b>{o.label}</b>{o.info && <small>{o.info}</small>}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function Stepper({ value, min, max, onChange, less, more }: {
  value: number; min: number; max: number; onChange: (n: number) => void; less: string; more: string;
}) {
  return (
    <span className="stepper">
      <button type="button" aria-label={less} disabled={value <= min} onClick={() => onChange(value - 1)}>{"\u2212"}</button>
      <output>{value}</output>
      <button type="button" aria-label={more} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </span>
  );
}
