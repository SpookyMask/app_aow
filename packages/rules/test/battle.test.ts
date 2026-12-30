import { describe, expect, it } from 'vitest';
import { resolveBattle, chooseRetreat, canFire, type Side, type BattleInput } from '../src/battle.js';

function side(p: Partial<Side> & Pick<Side, 'player' | 'strength' | 'choice'>): Side {
  return {
    holding: false,
    shaken: false,
    forcedMarch: false,
    previous: null,
    canRetreat: true,
    retreatTo: 'A2',
    ...p,
  };
}

const battle = (a: Side, b: Side, extra: Partial<BattleInput> = {}): BattleInput => ({
  region: 'N2',
  weather: 'clear',
  initiative: 'A',
  a,
  b,
  ...extra,
});

describe('AT1: section 7 worked example', () => {
  it('Crimson 9, Azure 8; Crimson wins by 1; both lose 1 strength; Azure retreats', () => {
    const r = resolveBattle(
      battle(
        side({ player: 'A', strength: 5, holding: true, choice: { direct: 'holdLine', indirect: 'reserve' }, retreatTo: 'A2' }),
        side({ player: 'B', strength: 6, choice: { direct: 'press', indirect: 'flank' }, retreatTo: 'B2' }),
      ),
    );
    expect(r.power).toEqual({ A: 8, B: 9 });
    expect(r.winner).toBe('B');
    expect(r.margin).toBe(1);
    expect(r.strengthChange).toEqual({ A: -1, B: -1 });
    expect(r.unityChange).toEqual({ A: -1, B: 0 });
    expect(r.retreats).toEqual({ A: 'A2' });
    expect(r.stayer).toBe('B');
  });
});

describe('AT2: equal power, one army Holding', () => {
  it('the Holding army wins a tie', () => {
    const r = resolveBattle(
      battle(
        side({ player: 'A', strength: 4, holding: true, choice: { direct: 'press', indirect: 'flank' } }),
        side({ player: 'B', strength: 4, choice: { direct: 'press', indirect: 'flank' } }),
        { region: 'N3' },
      ),
    );
    expect(r.winner).toBe('A');
    expect(r.lines.join('\n')).toMatch(/tied/);
  });
});

describe('AT4 and AT5: Desperate army and the gap', () => {
  // Attacker: Press + Flank. Defender (Holding, strength 8): Hold Line + Ambush.
  // Hold Line beats Press (+2 for B), Ambush beats Flank (+3 for B). B = 8 + 5 + 0 = 13.
  const attacker = { direct: 'press' as const, indirect: 'flank' as const };
  const defender = { direct: 'holdLine' as const, indirect: 'ambush' as const };
  const defenderSide = () => side({ player: 'B', strength: 8, holding: true, choice: defender, retreatTo: 'B2' });

  it('AT4: strength 3 with no retreat fights at 6 and is destroyed on a loss', () => {
    const r = resolveBattle(
      battle(side({ player: 'A', strength: 3, canRetreat: false, retreatTo: null, choice: attacker }), defenderSide(), { region: 'N3' }),
    );
    expect(r.power.A).toBe(6);
    expect(r.winner).toBe('B');
    expect(r.destroyed).toContain('A');
    // Margin 7 is the 6+ row: -2 Unity. Desperate adds -1 more (R7.9).
    expect(r.margin).toBe(7);
    expect(r.unityChange.A).toBe(-3);
  });

  it('AT5: the same army with the gap opened fights at 3 and may retreat', () => {
    const r = resolveBattle(
      battle(side({ player: 'A', strength: 3, canRetreat: true, retreatTo: 'A2', choice: attacker }), defenderSide(), { region: 'N3' }),
    );
    expect(r.lines.join('\n')).toContain('A: strength 3 = 3');
    expect(r.destroyed).not.toContain('A');
    expect(r.retreats.A).toBe('A2');
  });
});

describe('Tactic rules', () => {
  it('a repeated winning direct tactic gives 1 less (R7.4)', () => {
    const r = resolveBattle(
      battle(
        // Press beats Harry: +2, minus 1 for repeat = +1. Reserve loses to Flank: 0.
        side({ player: 'A', strength: 5, choice: { direct: 'press', indirect: 'reserve' }, previous: { direct: 'press', indirect: 'reserve' } }),
        // Harry loses to Press: 0. Flank beats Reserve: +3.
        side({ player: 'B', strength: 5, choice: { direct: 'harry', indirect: 'flank' } }),
        { region: 'N3' },
      ),
    );
    expect(r.power.A).toBe(6);
    expect(r.power.B).toBe(8);
  });

  it('Fire is only legal on Plains or Forest in Clear, Wind or Fog (R7.3)', () => {
    expect(canFire('Plains', 'clear')).toBe(true);
    expect(canFire('Forest', 'fog')).toBe(true);
    expect(canFire('Hills', 'clear')).toBe(false);
    expect(canFire('Plains', 'rain')).toBe(false);
  });

  it('a Withdraw by one side gives no Unity loss; the other stays; Press costs 1 strength', () => {
    const r = resolveBattle(
      battle(
        side({ player: 'A', strength: 5, choice: 'withdraw', retreatTo: 'A2' }),
        side({ player: 'B', strength: 5, holding: true, choice: { direct: 'press', indirect: 'flank' } }),
        { region: 'N3' },
      ),
    );
    expect(r.kind).toBe('withdrawal');
    expect(r.stayer).toBe('B');
    expect(r.unityChange).toEqual({ A: 0, B: 0 });
    expect(r.strengthChange.A).toBe(-1);
    expect(r.retreats.A).toBe('A2');
  });
});

describe('Retreat choice (R7.7, R7.8)', () => {
  it('picks the legal neighbour closest to the capital, then the lowest ID', () => {
    // N2 neighbours: A2, A4, N1, N4. A2 and A4 are one step from A1; A2 is lower.
    expect(chooseRetreat('N2', 'A', () => true)).toBe('A2');
    // If A2 is illegal, A4 is next.
    expect(chooseRetreat('N2', 'A', (id) => id !== 'A2')).toBe('A4');
    expect(chooseRetreat('N2', 'A', () => false)).toBeNull();
  });
});
