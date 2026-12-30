import { describe, expect, it } from "vitest";
import { distance, getRegion, REGIONS } from "../src";

const mirror = (id: string) =>
  ({ N1: "N1", N4: "N4", N7: "N7", N2: "N5", N5: "N2", N3: "N6", N6: "N3" })[id] ?? (id[0] === "A" ? "B" : "A") + id[1];

describe("map (section 2)", () => {
  it("has 15 regions and 32 two-way connections", () => {
    expect(REGIONS).toHaveLength(15);
    expect(REGIONS.flatMap((r) => r.links)).toHaveLength(64);
    for (const r of REGIONS) for (const id of r.links) expect(getRegion(id).links).toContain(r.id);
  });
  it("is mirrored left to right", () => {
    for (const r of REGIONS) {
      const m = getRegion(mirror(r.id));
      expect([m.terrain, m.value, m.supply]).toEqual([r.terrain, r.value, r.supply]);
      expect([...m.links].sort()).toEqual(r.links.map(mirror).sort());
    }
  });
  it("puts the capitals 4 moves apart", () => expect(distance("A1", "B1")).toBe(4));
});
