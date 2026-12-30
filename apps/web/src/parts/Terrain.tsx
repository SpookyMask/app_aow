import type { Terrain } from "@wai/engine";

/** Small brush drawings, centred on 0,0 and about 56 wide. */
const DRAWINGS: Record<Terrain, string[]> = {
  Capital: ["M-20 8H20", "M-15 8V-3M15 8V-3M-5 8V-3M5 8V-3", "M-24 -3Q0 -9 24 -3L17 -10Q0 -14 -17 -10Z", "M-13 -13Q0 -17 13 -13L8 -20Q0 -23 -8 -20Z"],
  Plains: ["M-26 6Q-13 0 0 5T26 4", "M-20 -4Q-8 -9 4 -5T22 -7", "M-12 1l3 -6M-8 1l1 -7M10 -1l3 -6M14 -1l1 -7"],
  Forest: ["M-16 8V1M0 10V0M16 8V1", "M-25 2Q-16 -18 -7 2Z", "M-10 1Q0 -24 10 1Z", "M7 2Q16 -18 25 2Z"],
  Hills: ["M-28 8Q-15 -18 -2 8", "M-8 -2Q6 -26 26 8", "M-18 0l3 6M8 -8l4 9"],
  Marsh: ["M-26 8Q-18 4 -10 8T6 8T22 8", "M-18 3V-12M-13 4V-7M-1 3V-15M4 4V-8M14 3V-11", "M-18 -12v-4M-1 -15v-4M14 -11v-4"],
  City: ["M-26 8H26", "M-22 8V-3H-8V8M-25 -3L-15 -10L-5 -3Z", "M-4 8V-8H12V8M-8 -8L4 -17L16 -8Z", "M14 8V-1H24V8", "M2 8V1H7V8"],
  Pass: ["M-30 8L-15 -18L-4 8", "M4 8L15 -18L30 8", "M-19 -10l4 4l3 -5M11 -10l4 5l3 -4", "M0 9Q-3 2 1 -4T0 -12"],
};

export function TerrainMark({ terrain }: { terrain: Terrain }) {
  return (
    <g className="terrain" aria-hidden="true">
      {DRAWINGS[terrain].map((d, i) => <path key={i} d={d} />)}
    </g>
  );
}
