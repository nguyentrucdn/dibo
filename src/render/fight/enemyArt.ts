import type Phaser from 'phaser';
import { LAND_R, JUMP_SEC, MONSTERS } from '../../game/battle/battle';
import type { EnemyField } from '../../game/enemies';
import { NEW, shieldOf } from '../../game/newEnemies';
import type { Monster } from '../../game/quests/types';
import type { Vec2 } from '../../map/types';
import { disc } from './disc';

/** What the new enemies are about to do, drawn on the warnings layer: above smoke and fire, below your vehicle. */
type G = Phaser.GameObjects.Graphics;
const RED = 0xff1744, BLUE = 0x40c4ff;
const ahead = (p: Vec2, a: number, m: number, side = 0): Vec2 => ({ x: p.x + Math.cos(a) * m - Math.sin(a) * side, y: p.y + Math.sin(a) * m + Math.cos(a) * side });
/** An open arc or a whole ring, from a few straight lines. */
function arc(g: G, p: Vec2, r: number, from: number, to: number, n: number) {
  g.strokePoints(Array.from({ length: n + 1 }, (_, i) => ahead(p, from + ((to - from) * i) / n, r)), false);
}
const ring = (g: G, p: Vec2, r: number) => arc(g, p, r, 0, Math.PI * 2, r > 12 ? 36 : 20);

/** A Rammer's path (while it revs, and what's left of it while it charges), rockets, and what a Shield tower protects. */
export function drawNewEnemies(g: G, t: number, f: EnemyField, up: Vec2): void {
  for (const e of f.enemies) {
    if (e.kind === 'rammer' && e.ram) drawRam(g, t, e.pos, e.ram, up);
    if (e.kind === 'rocketTruck' && e.cd < NEW.rocketTruck.windSec && !((e.frozenSec ?? 0) > 0)) {
      // About to fire: a red ring closing on the launcher.
      const k = 1 - e.cd / NEW.rocketTruck.windSec;
      disc(g.fillStyle(RED, 0.15 + 0.25 * k), e.pos.x, e.pos.y, 5);
      ring(g.lineStyle(0.7, RED, 0.95), e.pos, 9 - 5 * k);
    }
    if (e.kind === 'shieldTower' && !((e.frozenSec ?? 0) > 0)) {
      const r = NEW.shieldTower.rangeM * (1 + 0.012 * Math.sin(t * 2.5));
      disc(g.fillStyle(BLUE, 0.07), e.pos.x, e.pos.y, r);
      ring(g.lineStyle(0.5, 0x0277bd, 0.75), e.pos, r);
      // A glint running round the bubble.
      arc(g.lineStyle(1, 0xe1f5fe, 0.9), e.pos, r, t, t + 0.6, 6);
    }
    const tower = shieldOf(f, e);
    if (tower) {
      g.lineStyle(0.9, 0x01579b, 0.55).lineBetween(tower.pos.x, tower.pos.y, e.pos.x, e.pos.y);
      g.lineStyle(0.4, 0x80d8ff, 0.7 + 0.3 * Math.sin(t * 9)).lineBetween(tower.pos.x, tower.pos.y, e.pos.x, e.pos.y);
      disc(g.fillStyle(BLUE, 0.22), e.pos.x, e.pos.y, 5.6);
      ring(g.lineStyle(0.5, 0xb3e5fc, 0.95), e.pos, 5.6);
    }
  }
  for (const r of f.rockets) {
    const at = (m: number, side = 0) => ahead(r.pos, r.dir, m, side), len = 3.4 + Math.sin(t * 45);
    for (const [k, color] of [[1, 0xff6d00], [0.6, 0xffeb3b], [0.3, 0xffffff]] as const) g.fillStyle(color, 0.95).fillPoints([at(-1.4, 0.8 * k), at(-1.4, -0.8 * k), at(-1.4 - len * k)], true);
    g.fillStyle(0xb71c1c, 1).lineStyle(0.35, 0x3b0a0a, 1);
    for (const s of [1, -1]) g.fillPoints([at(-1.6, 1.7 * s), at(-0.2, 0.7 * s), at(-1.4, 0.7 * s)], true);
    const body = [at(-1.5, 0.75), at(1, 0.75), at(2.6), at(1, -0.75), at(-1.5, -0.75)];
    g.fillStyle(0xeceff1, 1).fillPoints(body, true).strokePoints(body, true);
    g.fillStyle(RED, 1).fillPoints([at(1, 0.75), at(2.6), at(1, -0.75)], true);
    // It has you in its sights: a blinking ring, so it stands out from your own missiles.
    if (Math.floor(t * 6) % 2 === 0) ring(g.lineStyle(0.35, RED, 0.9), r.pos, 3.6);
  }
}

function drawRam(g: G, t: number, p: Vec2, ram: NonNullable<EnemyField['enemies'][number]['ram']>, up: Vec2) {
  const N = NEW.rammer, half = N.touchM + 0.6;
  if (ram.state === 'rev' || ram.state === 'charge') {
    const rev = ram.state === 'rev', L = rev ? N.chargeM : ram.leftM, k = rev ? 1 - ram.leftSec / N.revSec : 1, at = (m: number, s: number) => ahead(p, ram.dir, m, s);
    const strip = (to: number) => [at(0, half), at(to, half), at(to, -half), at(0, -half)];
    g.fillStyle(RED, 0.16 + 0.1 * Math.sin(t * 16)).fillPoints(strip(L), true);
    if (rev) g.fillStyle(RED, 0.22).fillPoints(strip(L * k), true);   // fills up as it gets ready
    g.lineStyle(0.45, RED, 0.95).strokePoints(strip(L), true);
    // Chevrons running the way it will go.
    g.lineStyle(0.9, 0xffffff, 0.85);
    for (let m = (t * 24) % 7; m < L - 2; m += 7) g.strokePoints([at(m, half * 0.6), at(m + 1.8, 0), at(m, -half * 0.6)], false);
  }
  if (ram.state === 'stall') {
    // Stars going round over it: it can't do anything for a moment.
    const c = { x: p.x + up.x * 5, y: p.y + up.y * 5 };
    for (let i = 0; i < 3; i++) { const a = t * 5 + (i / 3) * Math.PI * 2; disc(g.fillStyle(0xffeb3b, 1), c.x + Math.cos(a) * 3, c.y + Math.sin(a) * 1.4, 0.7); }
  }
}

/** A Boom bug's burning fuse and how far its blast will reach, a Beetle's armour, and where a frog comes down. */
export function drawMonsterTricks(g: G, t: number, monsters: readonly Monster[], up: Vec2): void {
  for (const m of monsters) {
    if (m.fuse !== undefined) {
      const k = 1 - m.fuse / NEW.boomBug.fuseSec, r = NEW.boomBug.blastM;
      // Blinks faster and faster.
      const on = Math.sin(m.fuse > 0 ? 30 * k * k + t * 3 : 0) > 0;
      disc(g.fillStyle(RED, on ? 0.3 : 0.12), m.pos.x, m.pos.y, r);
      ring(g.lineStyle(0.5, RED, 0.95), m.pos, r);
      ring(g.lineStyle(0.4, 0xffffff, 0.8), m.pos, Math.max(0.5, r * (1 - k)));
      const s = { x: m.pos.x + up.x * 6.4, y: m.pos.y + up.y * 6.4 };
      disc(disc(g.fillStyle(0xff6d00, 0.9), s.x, s.y, 1 + 0.4 * Math.sin(t * 40)).fillStyle(0xfff59d, 1), s.x, s.y, 0.6);
    }
    if (m.kind === 'beetle' && m.face !== undefined) {
      const half = NEW.beetle.armour / 2, r = 6.1 * MONSTERS.beetle.size;
      arc(g.lineStyle(1.5, 0x0d1538, 0.9), m.pos, r, m.face - half, m.face + half, 10);
      arc(g.lineStyle(0.8, 0x82b1ff, 1), m.pos, r, m.face - half, m.face + half, 10);
    }
    if (m.hop) {
      const k = 1 - m.hop.leftSec / JUMP_SEC, { x, y } = m.hop.to;
      disc(g.fillStyle(0x000000, 0.15 + 0.25 * k), x, y, 1.5 + 2.5 * k);
      ring(g.lineStyle(0.5, RED, 0.9), m.hop.to, LAND_R);
    }
  }
}
