import { describe, it, expect } from 'vitest';
import { BATTLE_SCOOTER_SVG, SCOOTER_SVG } from '../../src/render/scooterArt';
import { svgDataUri } from '../../src/render/tankArt';

describe('scooter art', () => {
  it('is an ASCII 128×128 SVG that round-trips through a data URI', () => {
    expect(SCOOTER_SVG).toMatch(/^<svg [^>]*viewBox="0 0 128 128"/);
    expect(/^[\x20-\x7e]*$/.test(SCOOTER_SVG)).toBe(true);
    expect(atob(svgDataUri(SCOOTER_SVG).split(',')[1])).toBe(SCOOTER_SVG);
  });
});

describe('the scooter in the fighting modes', () => {
  it('is its own drawing, the same size: guns and an ammo crate, no food box', () => {
    expect(BATTLE_SCOOTER_SVG).toMatch(/^<svg [^>]*viewBox="0 0 128 128"/); expect(/^[\x20-\x7e]*$/.test(BATTLE_SCOOTER_SVG)).toBe(true);
    expect(atob(svgDataUri(BATTLE_SCOOTER_SVG).split(',')[1])).toBe(BATTLE_SCOOTER_SVG);
    expect(BATTLE_SCOOTER_SVG).not.toBe(SCOOTER_SVG); expect(BATTLE_SCOOTER_SVG).not.toContain('url(#box)');
  });
});

import { AMBULANCE_SVG, ICECREAM_SVG, SPORTS_SVG, TRUCK_SVG } from '../../src/render/vehicleArt';
describe('vehicle art', () => {
  it('the new vehicles are ASCII 128×128 SVGs that round-trip through a data URI', () => {
    for (const s of [SPORTS_SVG, AMBULANCE_SVG, ICECREAM_SVG, TRUCK_SVG]) {
      expect(s).toMatch(/^<svg [^>]*viewBox="0 0 128 128"/);
      expect(/^[\x20-\x7e]*$/.test(s)).toBe(true);
      expect(atob(svgDataUri(s).split(',')[1])).toBe(s);
    }
  });
});

import { SHOOTER_ART, shooterTexture } from '../../src/render/shooterArt';
describe('shooter art', () => {
  it('each shooter has an ASCII 128×128 base; all but the zapper, Rammer, Shield tower and bosses a 128×32 gun', () => {
    for (const [kind, art] of Object.entries(SHOOTER_ART)) {
      expect(art.base).toMatch(/^<svg [^>]*viewBox="0 0 128 128"/);
      expect(art.base.endsWith('</svg>')).toBe(true);
      expect(/^[\x20-\x7e]*$/.test(art.base)).toBe(true);
      expect(atob(svgDataUri(art.base).split(',')[1])).toBe(art.base);
      if (['zapper', 'rammer', 'minelayer', 'shieldTower', 'fortress', 'airship', 'hq', 'hive', 'silo', 'carrier', 'walker', 'mothership', 'driller', 'eggSac', 'siloHatch'].includes(kind)) expect(art.gun).toBeUndefined();
      else {
        expect(art.gun).toMatch(/^<svg [^>]*viewBox="0 0 128 32"/);
        expect(/^[\x20-\x7e]*$/.test(art.gun!)).toBe(true);
      }
    }
    expect(Object.keys(SHOOTER_ART).sort()).toEqual(['airship', 'carrier', 'catapult', 'driller', 'eggSac', 'fortress', 'helicopter', 'hive', 'hq', 'minelayer', 'mothership', 'outpost', 'rammer', 'rocketTruck', 'shieldTower', 'silo', 'siloHatch', 'sniper', 'spinner', 'turret', 'walker', 'zapper']);
    expect(shooterTexture('sniper', 'gun')).toBe('shooter-sniper-gun');
  });
});

import { ARMED } from '../../src/render/armedArt';
import { VEHICLE_IDS } from '../../src/game/vehicles';
import { TAXI_SVG } from '../../src/render/taxiArt';
describe('everyday vehicles in the fighting modes', () => {
  it('each is armed there, and still itself underneath; the tank needs nothing', () => {
    expect(Object.keys(ARMED).sort()).toEqual([...VEHICLE_IDS.filter(v => v !== 'tank' && v !== 'scooter'), 'hoverbike'].sort());
    const plain = { taxi: TAXI_SVG, sports: SPORTS_SVG, ambulance: AMBULANCE_SVG, icecream: ICECREAM_SVG, truck: TRUCK_SVG };
    for (const [k, svg] of Object.entries(ARMED)) {
      expect(svg, k).toMatch(/^<svg [^>]*viewBox="0 0 128 128"/); expect(/^[\x20-\x7e]*$/.test(svg), k).toBe(true); expect(svg.match(/<\/svg>/g), k).toHaveLength(1); expect(svg, k).toContain('url(#gunmetal)');
      if (k in plain) expect(svg.startsWith(plain[k as keyof typeof plain].replace('</svg>', '')), k).toBe(true);
    }
  });
});
