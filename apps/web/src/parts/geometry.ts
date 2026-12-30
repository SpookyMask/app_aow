import { REGION_IDS } from "@wai/engine";

export const POSITION: Record<string, [x: number, y: number]> = {
  A1: [92, 330], A2: [232, 140], A3: [232, 520], A4: [262, 330],
  N1: [500, 88], N2: [392, 222], N3: [392, 438], N4: [500, 330], N5: [608, 222], N6: [608, 438], N7: [500, 572],
  B1: [908, 330], B2: [768, 140], B3: [768, 520], B4: [738, 330],
};

/** An uneven, brush-like outline. Always the same for the same region. */
export function blob(id: string, rx: number, ry: number): string {
  const seed = [...id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7);
  const points = Array.from({ length: 12 }, (_, i) => {
    const angle = (i / 12) * Math.PI * 2;
    const wobble = 0.93 + 0.13 * Math.abs(Math.sin(seed * (i + 1) * 0.73));
    return [Math.cos(angle) * rx * wobble, Math.sin(angle) * ry * wobble];
  });
  const mid = (a: number[], b: number[]) => `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;
  const n = points.length;
  return `M${mid(points[n - 1], points[0])}` +
    points.map((p, i) => `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(p, points[(i + 1) % n])}`).join("") + "Z";
}

/** The nearest region in the direction of an arrow key. */
export function neighborInDirection(from: string, key: string): string | null {
  const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key] ?? [0, 0];
  if (!dx && !dy) return null;
  const [x, y] = POSITION[from];
  let best: string | null = null;
  let bestScore = Infinity;
  for (const id of REGION_IDS) {
    const [ox, oy] = [POSITION[id][0] - x, POSITION[id][1] - y];
    const ahead = ox * dx + oy * dy;
    const aside = Math.abs(ox * dy) + Math.abs(oy * dx);
    if (ahead <= 20 || aside > ahead * 1.8) continue;
    const score = ahead + aside * 1.5;
    if (score < bestScore) [best, bestScore] = [id, score];
  }
  return best;
}
