import { useRef } from "react";
import { getRegion, REGIONS, type Player, type RegionState } from "@wai/engine";
import { t } from "../i18n";
import { blob, neighborInDirection, POSITION } from "./geometry";
import { TerrainMark } from "./Terrain";

export type MapPiece = { id: string; owner: Player; region: string; /** Own strength, 0 for a decoy, null if unknown. */ strength: number | null; note?: string };
export type Arrow = { from: string; path: string[]; strength: number };

type Props = {
  regions: Record<string, RegionState>;
  pieces: MapPiece[];
  arrows?: Arrow[];
  battles?: string[];
  selected?: string | null;
  targets?: ReadonlySet<string>;
  onSelect?: (region: string) => void;
  onHover?: (region: string | null) => void;
};

const RX = 66;
const RY = 52;
const ROADS = REGIONS.flatMap((r) => r.links.filter((id) => id > r.id).map((id) => [r.id, id] as const));

export function GameMap({ regions, pieces, arrows = [], battles = [], selected, targets, onSelect, onHover }: Props) {
  const nodes = useRef(new Map<string, SVGGElement>());

  const label = (id: string) => {
    const r = getRegion(id);
    const here = pieces.filter((p) => p.region === id).map((p) => {
      if (p.strength === null) return t("map.enemy") + (p.note ? t("map.note", { note: p.note }) : "");
      return p.strength === 0 ? t("map.myDecoy") : t("map.myArmy", { n: p.strength });
    }).join("");
    return t("map.region", {
      name: t(`region.${id}`), terrain: t(`terrain.${r.terrain}`), value: r.value, supply: r.supply,
      controller: t(`player.${regions[id].controller ?? "none"}`),
      state: regions[id].ravaged ? t("map.ravaged") : "", pieces: here + (targets?.has(id) ? t("map.target") : ""),
    });
  };

  return (
    <svg className="map" viewBox="0 0 1000 660" role="group" aria-label={t("map.label")}>
      <defs>
        <pattern id="pattern-A" width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0V11" className="hatch hatch-A" />
        </pattern>
        <pattern id="pattern-B" width="13" height="13" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="2.2" className="dot-B" /><circle cx="10.5" cy="10.5" r="2.2" className="dot-B" />
        </pattern>
        <filter id="brush" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" />
          <feDisplacementMap in="SourceGraphic" scale="7" />
        </filter>
        <radialGradient id="wash"><stop offset="55%" stopOpacity="0" /><stop offset="100%" stopOpacity="0.28" /></radialGradient>
        <marker id="arrowhead" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10Z" className="arrowhead" />
        </marker>
      </defs>

      <g className="roads" filter="url(#brush)" aria-hidden="true">
        {ROADS.map(([a, b]) => <path key={a + b} d={`M${POSITION[a].join(" ")}L${POSITION[b].join(" ")}`} />)}
      </g>

      {REGIONS.map(({ id, terrain, value, supply }) => {
        const [x, y] = POSITION[id];
        const { controller, ravaged } = regions[id];
        const names = ["region", controller ? `owner-${controller}` : "owner-none", ravaged && "ravaged",
          selected === id && "selected", targets?.has(id) && "target", battles.includes(id) && "battle"];
        return (
          <g
            key={id} ref={(node) => { if (node) nodes.current.set(id, node); else nodes.current.delete(id); }}
            className={names.filter(Boolean).join(" ")} transform={`translate(${x} ${y})`}
            role={onSelect ? "button" : "img"} tabIndex={onSelect ? 0 : undefined} aria-label={label(id)}
            aria-pressed={onSelect ? selected === id : undefined} data-region={id}
            onClick={() => onSelect?.(id)}
            onMouseEnter={() => onHover?.(id)} onMouseLeave={() => onHover?.(null)}
            onFocus={() => onHover?.(id)} onBlur={() => onHover?.(null)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect?.(id);
              }
              const next = neighborInDirection(id, e.key);
              if (next) {
                e.preventDefault();
                nodes.current.get(next)?.focus();
              }
            }}
          >
            <path className="ring" d={blob(id, RX + 7, RY + 7)} />
            <path className="land" d={blob(id, RX, RY)} />
            {controller && <path className="pattern" d={blob(id, RX, RY)} fill={`url(#pattern-${controller})`} />}
            <path d={blob(id, RX, RY)} fill="url(#wash)" />
            <path className="edge" d={blob(id, RX, RY)} filter="url(#brush)" />
            {ravaged && (
              <path className="cracks" aria-hidden="true"
                d="M-58 -14L-34 -6L-22 -20L-4 -8M-34 -6L-28 12L-44 26M60 4L38 -2L26 14L6 10M38 -2L34 -22L48 -34M-8 44L-2 26L-16 16M-2 26L16 34" />
            )}
            <g transform="translate(0 -22)"><TerrainMark terrain={terrain} /></g>
            <text className="name" y="13">{t(`region.${id}`)}</text>
            <g className="numbers" aria-hidden="true">
              <rect x="-31" y="21" width="24" height="18" rx="2" className="value-box" /><text x="-19" y="35">{value}</text>
              <circle cx="19" cy="30" r="10" className="supply-box" /><text x="19" y="35">{supply}</text>
            </g>
          </g>
        );
      })}

      <g className="arrows" aria-hidden="true">
        {arrows.filter((a) => a.path.length).map((a, i) => {
          const points = [a.from, ...a.path].map((id) => POSITION[id]);
          const [end, before] = [points.at(-1)!, points.at(-2)!];
          const line = [edgePoint(points[0], points[1], 56, 46), ...points.slice(1, -1), edgePoint(end, before, 66, 54)].map((p) => p.map(Math.round).join(" ")).join("L");
          return (
            <g key={i}>
              <path className="arrow" d={`M${line}`} markerEnd="url(#arrowhead)" />
              {a.strength > 0 && <ArrowLabel at={[(points[0][0] + points[1][0]) / 2, (points[0][1] + points[1][1]) / 2]} text={a.strength} />}
            </g>
          );
        })}
      </g>

      <g className="pieces" aria-hidden="true">
        {pieces.map((p) => {
          const [x, y] = POSITION[p.region];
          return (
            <g key={p.id} className={`piece piece-${p.owner}`} transform={`translate(${x + (p.owner === "A" ? -58 : 58)} ${y - 36})`}>
              <PieceShape owner={p.owner} />
              <text y="8">{p.strength === null ? "?" : p.strength === 0 ? "\u2013" : p.strength}</text>
              {p.note && <path className="note-mark" d="M9 -21h13v13l-5 -3l-8 0z" />}
            </g>
          );
        })}
      </g>
      <g aria-hidden="true">
        {battles.map((id) => (
          <path key={id} className="swords" transform={`translate(${POSITION[id].join(" ")})`} d="M-16 -62L14 -34M16 -62L-14 -34M8 -32l8 -8M-8 -32l-8 -8" />
        ))}
      </g>
    </svg>
  );
}

/** A point on the outline of the region at `from`, on the side of `to`. */
function edgePoint(from: number[], to: number[], rx: number, ry: number): number[] {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const scale = 1 / Math.hypot(dx / rx, dy / ry);
  return [from[0] + dx * scale, from[1] + dy * scale];
}

const ArrowLabel = ({ at, text }: { at: number[]; text: number }) => (
  <g transform={`translate(${at[0]} ${at[1]})`} className="arrow-label"><circle r="13" /><text y="6">{text}</text></g>
);

/** Azure pieces are square and Crimson pieces are round, so colour is never the only sign (U7). */
export function PieceShape({ owner }: { owner: Player }) {
  return owner === "A" ? (
    <><rect x="-19" y="-16" width="38" height="38" rx="4" className="wood-side" /><rect x="-19" y="-20" width="38" height="38" rx="4" className="wood" /></>
  ) : (
    <><circle cy="3" r="21" className="wood-side" /><circle cy="-1" r="21" className="wood" /></>
  );
}
