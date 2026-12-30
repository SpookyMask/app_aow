export type Settings = { textSize: 100 | 125 | 150 | 200; reduceMotion: boolean };
export const TEXT_SIZES: Settings["textSize"][] = [100, 125, 150, 200];
const KEY = "whole-and-intact.settings";

export function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    return { textSize: TEXT_SIZES.includes(s.textSize!) ? s.textSize! : 100, reduceMotion: s.reduceMotion === true };
  } catch {
    return { textSize: 100, reduceMotion: false };
  }
}

export function applySettings(s: Settings): void {
  const root = document.documentElement;
  root.style.fontSize = `${s.textSize}%`;
  root.style.setProperty("--text-scale", String(s.textSize / 100));
  root.dataset.text = String(s.textSize);
  root.dataset.motion = s.reduceMotion ? "reduce" : "normal";
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Not saved. The setting still works until the page is closed.
  }
}
