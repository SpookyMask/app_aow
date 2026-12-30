import { getRegion, makeRandom, other, type Player, type SkirmishSetup, type Weather } from "@wai/engine";

const REGIONS = ["N1", "N2", "N3", "N4", "N5", "N6", "N7", "A4", "B4", "A2", "B2"];

/** A random but fair-sized battle. About one in five leaves the attacker without a retreat. */
export function randomSkirmish(seed: number): SkirmishSetup {
  const r = makeRandom(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)];
  const region = pick(REGIONS);
  const { home, links } = getRegion(region);
  const attacker: Player = home ? other(home) : pick(["A", "B"] as const);
  const defender = other(attacker);
  const open = !home && r() < 0.25;
  // Each side comes from its own half of the map where possible.
  const from = (p: Player) => {
    const own = links.filter((id) => getRegion(id).home === p);
    return pick(own.length ? own : links.filter((id) => getRegion(id).home === null));
  };
  const entry = { [attacker]: from(attacker), [defender]: open ? from(defender) : null } as Record<Player, string | null>;
  const control: Record<string, Player | null> = { [region]: open ? null : defender };
  if (!open && r() < 0.35) for (const id of links) if (getRegion(id).home === null) control[id] = defender;
  const base = 3 + Math.floor(r() * 4);
  const strength = { [defender]: base, [attacker]: Math.min(8, base + Math.floor(r() * 4) - 1) } as Record<Player, number>;
  return { region, weather: pick<Weather>(["clear", "clear", "clear", "rain", "wind", "fog"]), strength, entry, control, initiative: pick(["A", "B"] as const) };
}
