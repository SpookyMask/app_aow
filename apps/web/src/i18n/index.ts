import en from "./en.json";

export type Key = keyof typeof en;
type Values = Record<string, string | number>;

const texts: Record<string, string> = en;

/** Looks up a text. All text on screen comes from the language file (U8). */
export function t(key: string, values: Values = {}): string {
  const text = texts[key];
  if (text === undefined) {
    if (import.meta.env?.DEV) console.error(`Missing text: ${key}`);
    return key;
  }
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? `{${name}}`));
}

export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : "0");
