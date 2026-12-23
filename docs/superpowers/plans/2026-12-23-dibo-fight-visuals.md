# Fancier Fights Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gunshots, explosions, fire, hits, kills, big moments and your vehicle all look powerful in the three solo fight modes, with most of it in matches too.

**Architecture:** Two pure, tested modules decide what to show: `fxRules.ts` (streaks, number merging, slow motion, caps, light mode) and `frameDiff.ts` (what appeared, was hit or died since the last frame). Small drawing modules, one per kind of effect, are called by `RunScene`. Comparing frames works for matches as well, so no network message changes.

**Tech Stack:** TypeScript strict, Phaser 3.90, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-23-dibo-fight-visuals-design.md`

## Global Constraints

- No rule changes. The only edit under `src/game/` is a new `splash` entry in the `Fx` list, pushed where goo hits a building. `src/net/` isn't touched. Existing tests pass unedited.
- Caps, oldest removed first: 6 fires, 12 numbers, 40 marks, 30 shell cases.
- Times: wreck fire 5 s; numbers 0.6 s, merged within 0.15 s; streak window 2 s; freeze 0.06 s at most every 1.5 s; last-kill slow motion 0.6 s at 30%; portal 0.5 s; tyre marks 4 s; shell cases 1 s.
- Light effects: under 40 frames a second for 2 s in a row, then for the rest of that run. Half the particles, no shell cases, no embers.
- Reduced motion (`prefers-reduced-motion: reduce`): no shake, freeze or slow motion.
- Matches: no numbers, streaks, freeze or slow motion.
- Depths: scorch and marks 3.9, vehicle shadow 5.7, fires and smoke 5.45, bursts and explosions 5.5, numbers 5.55. Warnings and shots stay at 5.6–5.65, above all of those.
- Branch `fight-visuals`. Commits end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Don't push. Ask before starting the dev server.

## Decisions the spec leaves open

- Slow motion scales the time given to `stepRun` and to the effects. A freeze runs at 2% speed rather than 0, so no rule ever sees a zero-length frame.
- An enemy that moves over 20 m in one frame was relocated ahead of you, so it counts as an arrival. (Deflect throws 10 m; a frog moves far less than that per frame.) Enemies already there when the run starts get no portal.
- Portals and drop-ins are drawn only if they're on screen.
- Streaks count your own kills (`zaps` or `kills` going up), not monsters that pop against you.
- When the castle falls, the results screen waits 0.9 s for the tower to blow.

## Review Focus

- Leaving, losing or winning during slow motion: the next run starts at normal speed with no effects left over. Tasks 1 and 6.
- A machine-gun on the MBT killing several shooters a second: the picture must not stutter from repeated freezes. Task 1.
- A monster relocated or thrown must not show a false damage number, burst or portal. Task 2.
- A smoke-covered shooter about to fire: its warning is still visible. Tasks 4 and 8.
- A match guest's jumpy snapshots: no portals or bursts for monsters that merely skipped ahead. Task 2.

## Files

| File | Holds |
|---|---|
| `src/render/fight/fxRules.ts` | New, pure: timing, merging, caps |
| `src/render/fight/frameDiff.ts` | New, pure: arrived, hit, gone |
| `src/render/fight/gunfire.ts` | New: muzzle flash, bolts, shell cases, splashes |
| `src/render/fight/blasts.ts` | New: three explosion sizes, wreck pieces, fires |
| `src/render/fight/monsterFx.ts` | New: bursts, squash, portals, the King, the castle |
| `src/render/fight/popups.ts` | New: numbers and streaks |
| `src/render/fight/vehicleFx.ts` | New: shadow, dust, marks, last-heart smoke, upgrade beam |
| `src/render/effects.ts` | Shared emitters; light mode, time scale, reduced motion |
| `src/scenes/RunScene.ts`, `src/ui/hud.ts` | Calls only |

---

### Task 1: The timing rules

**Files:** Create `src/render/fight/fxRules.ts`, `tests/render/fxRules.test.ts`.

**Produces:**

```ts
export const FX = {
  freezeSec: 0.06, freezeEverySec: 1.5, freezeRate: 0.02, slowSec: 0.6, slowRate: 0.3,
  streakSec: 2, mergeSec: 0.15, numberSec: 0.6, fireSec: 5, markSec: 4, caseSec: 1, portalSec: 0.5,
  maxFires: 6, maxNumbers: 12, maxMarks: 40, maxCases: 30, lightBelowFps: 40, lightAfterSec: 2,
};
export class TimeWarp { constructor(enabled: boolean); freeze(): void; slow(): void; step(realDt: number): number /* game dt */; readonly rate: number }
export class Streak { add(kills: number): number; tick(dt: number): void; readonly count: number }
export type DmgNumber = { key: string; pos: Vec2; n: number; age: number };
export function addNumber(list: DmgNumber[], key: string, pos: Vec2, n: number): void;
export function pushCapped<T>(list: T[], item: T, max: number): T[];   // returns what was dropped
export class FpsGuard { step(realDt: number): boolean /* light */ }
```

- [ ] **Step 1: Write the failing tests:**
  - `a freeze lasts 0.06 s and can't repeat within 1.5 s`: 10 `freeze()` calls over 1 s at 60 fps lose under 0.07 s of game time.
  - `slow motion gives 30% for 0.6 s, then full speed`; a freeze during it doesn't extend it.
  - `a disabled warp always returns the real dt`.
  - `a new warp starts at full speed`, and `step` never returns 0 for a positive dt.
  - `a streak grows with kills under 2 s apart and resets after`; three kills at once add 3.
  - `numbers on one target within 0.15 s merge`; at 0.2 s they're separate; different targets never merge; a 13th drops the oldest.
  - `light mode comes on after 2 s under 40 fps and stays on`; a single 300 ms hitch, or 1.9 s of slow frames, doesn't trigger it.
- [ ] **Step 2:** Run `npx vitest run tests/render/fxRules.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement. **Step 4:** Run again, plus `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5:** Commit `Fight effects: timing rules`.

### Task 2: What changed since the last frame, and the splash

**Files:** Create `src/render/fight/frameDiff.ts`, `tests/render/frameDiff.test.ts`. Modify `src/game/fx.ts`, `src/game/breakthrough.ts`, `src/game/arsenal.ts`. Test `tests/game/fx.test.ts`.

**Produces:**

```ts
type Seen<K> = { id: number; kind: K; pos: Vec2; hp?: number };
export type Diff<K> = { arrived: Seen<K>[]; hit: (Seen<K> & { dmg: number })[]; gone: (Seen<K> & { dmg: number })[] };  // gone.dmg: the hp it had left
export class FrameDiff<K> { step(now: readonly Seen<K>[]): Diff<K> }      // first call: everything empty
export const JUMP_M = 20;
// game/fx.ts: { k: 'splash'; pos: Vec2; dir: number }
```

- [ ] **Step 1: Write the failing tests:**
  - `the first frame reports nothing`.
  - `new ids arrive; lower hp is a hit with the difference; missing ids are gone where they last were`.
  - `a jump over 20 m is an arrival, not a hit or a kill`; a 10 m throw is nothing.
  - `healed or unchanged hp reports nothing`; the caller changing positions afterwards doesn't change what was remembered.
  - `goo hitting a building leaves a splash` in Breakthrough and Survival, once per shot, at the wall; a shot that runs out of range leaves none.
- [ ] **Step 2:** Run both files. Expected: FAIL. **Step 3:** Implement, copying positions each frame.
- [ ] **Step 4:** Run the full suite and tsc. Expected: PASS, with existing tests unedited.
- [ ] **Step 5:** Commit `Fight effects: frame comparison and wall splashes`.

### Task 3: Gunshots

**Files:** Create `src/render/fight/gunfire.ts`. Modify `src/render/effects.ts`, `src/scenes/RunScene.ts`.

**Produces:**

```ts
export class Gunfire {
  constructor(scene: Phaser.Scene, fx: Effects);
  muzzle(p: Vec2, dir: number, level: number, cases: boolean): void;
  splash(p: Vec2, dir: number): void;
  drawShots(glow: Phaser.GameObjects.Graphics, t: number, shots: readonly { pos: Vec2; dir?: Vec2 }[], level: number): void;
  update(dt: number): void; destroy(): void;
}
// Effects: light: boolean; reduced: boolean; setRate(rate: number): void
```

- [ ] **Step 1:** Implement as in the spec's Gunshots section. Bolt levels: 1 today's bolt; 2 1.5× longer; 3 with sparks along the trail; 4 1.5× thicker with a jagged edge. Shot counts come from the game already.
- [ ] **Step 2:** `Effects`: halve particle counts when `light`; ignore `shake` when `reduced`; `setRate` sets every emitter's `timeScale`.
- [ ] **Step 3:** Connect: every place that flashes your muzzle today (solo and match), the `splash` event, `drawShotsAndPoofs`, and missile flames. Cases for the tank, IFV and MBT only. In matches, level is the shot's `power`.
- [ ] **Step 4:** Run the full suite, tsc and `npm run build`. Expected: PASS. Commit `Gunshots: flashes, bolts by level, shell cases, splashes`.

### Task 4: Explosions and fire

**Files:** Create `src/render/fight/blasts.ts`. Modify `src/render/effects.ts`, `src/scenes/RunScene.ts`.

**Produces:**

```ts
export class Blasts {
  constructor(scene: Phaser.Scene, fx: Effects);
  small(p: Vec2): void; medium(p: Vec2): void; huge(p: Vec2, r: number): void;
  burn(p: Vec2, sec?: number): void;                    // default FX.fireSec
  flicker(p: Vec2, dt: number, strength: number): void; // a few flames this frame: last-hit shooters, your last heart
  update(dt: number): void; destroy(): void;
}
```

- [ ] **Step 1:** Implement the spec's size table and Fire section. Wreck pieces fly out, bounce once and fade. Flames are at most 4 m tall and last 5 s, dying down in the last second.
- [ ] **Step 2:** Connect: `land` = small; `boom` = medium plus `burn`; `blast` = huge when `r >= 10`, otherwise small; shooters with `hp === 1` flicker as well as smoke.
- [ ] **Step 3:** Run the full suite, tsc and build. Expected: PASS. Commit `Explosions in three sizes, and burning wrecks`.

### Task 5: Monsters, the King and the castle

**Files:** Create `src/render/fight/monsterFx.ts`. Modify `src/scenes/RunScene.ts`, `src/ui/hud.ts`, `src/audio/sfx.ts`, `src/strings.ts`, `tests/audio/sfx.test.ts`.

**Consumes:** `FrameDiff`, `Effects`, `Blasts`. **Produces:**

```ts
export const BURST: Record<MonsterKind, { color: number; style: 'goo' | 'wisp' | 'puff' | 'rocks' | 'royal' }>;
export class MonsterFx {
  arrive(m: { id: number; kind: MonsterKind; pos: Vec2 }): void;
  hit(id: number): void; burst(kind: MonsterKind, p: Vec2): void;
  /** Extra scale, lift (m) and alpha for a monster's sprite this frame. */
  pose(id: number): { sx: number; sy: number; lift: number; alpha: number };
  shooterDrop(p: Vec2): void;
  castle(g: Phaser.GameObjects.Graphics, t: number, c: Castle, nearestM: number): void;  // nearestM: closest monster to the wall
  towerFalls(c: Castle, from: Vec2): void;
  update(dt: number): void; destroy(): void;
}
// SfxName: 'slam'. STRINGS.kingBanner = 'King Slime!'
```

- [ ] **Step 1:** Test: `every monster kind has a burst` (keys of `BURST` equal keys of `MONSTERS`). Run. Expected: FAIL.
- [ ] **Step 2:** Implement the spec's Hits and kills and Big moments sections. The King falls for 0.7 s with a growing shadow at its true position, then slams.
- [ ] **Step 3:** Connect `FrameDiff` for monsters and shooters, in solo and matches. The green pop is replaced by `burst`; the "too tough" ding stays. The wave banner scales in from 1.8 to 1 over 0.25 s. An `overrun` in solo calls `towerFalls` and delays `finish()` by 0.9 s; pressing Menu in that time still leaves at once.
- [ ] **Step 4:** Run the full suite, tsc and build. Expected: PASS. Commit `Monster bursts, portals, the King's landing, the castle`.

### Task 6: Numbers, streaks, freeze and slow motion

**Files:** Create `src/render/fight/popups.ts`. Modify `src/scenes/RunScene.ts`.

**Produces:** `class Popups { number(key: string, p: Vec2, n: number): void; streak(count: number, at: Vec2): void; update(dt: number, camRot: number): void; destroy(): void }`. Text objects are reused, never created per hit.

- [ ] **Step 1:** Implement. Numbers rise 4 m and fade. Streaks show from ×2, 9 m above your vehicle, going from yellow at ×2 to red at ×8 and over.
- [ ] **Step 2:** Connect, solo fights only:
  - `const dt = warp.step(realDt)` feeds `stepRun`, `fx.update`, `fx.setRate` and the drawing modules. Button reading keeps the real dt.
  - `freeze()` on a brute killed, a shooter destroyed or a bomb. `slow()` when the castle fight's last monster of a wave goes and none are left to spawn.
  - New warp, streak, guard and diffs in `create()`; every module destroyed on scene shutdown.
- [ ] **Step 3:** Run the full suite, tsc and build. Expected: PASS. Commit `Damage numbers, streaks, freeze and slow motion`.

### Task 7: Your vehicle

**Files:** Create `src/render/fight/vehicleFx.ts`. Modify `src/scenes/RunScene.ts`.

**Produces:**

```ts
export class VehicleFx {
  constructor(scene: Phaser.Scene, fx: Effects, blasts: Blasts);
  update(dt: number, v: Vehicle, o: { offroad: boolean; tracks: boolean; dashing: boolean; lastHeart: boolean; visible: boolean }): void;
  upgrade(p: Vec2): void; lost(p: Vec2): void; destroy(): void;
}
```

- [ ] **Step 1:** Implement the spec's Your vehicle section and the Upgrade line. A sharp turn is over 1.5 rad/s at over 8 m/s. Crash sparks when `wobbleSec` rises above 0. `lastHeart` is 1 heart left, and no shield in Breakthrough.
- [ ] **Step 2:** Connect in the solo fights and for your own tank in matches (`visible` false while knocked out or driving a monster). Deliveries and races get none of it.
- [ ] **Step 3:** Run the full suite, tsc and build. Expected: PASS. Commit `Vehicle shadow, dust, marks, last-heart smoke, upgrade beam`.

### Task 8: Play-through

- [ ] **Step 1: Ask the user before starting the dev server.** Check at 390×844 and 1280×800, in each solo fight mode:
  - Screenshot each gun level, each explosion size, a burning wreck, every monster's burst, a portal, the King's landing, the castle falling, an upgrade, and the last heart.
  - With a railgun, a mortar and a pylon behind smoke and fire, their warnings are clearly visible.
  - Lose, win and press Menu during slow motion; the next run is at normal speed with nothing left over.
  - Reduced motion on: no shake, freeze or slow motion.
  - 20 shooters and constant fire for 20 s: record the average frame time before (main) and after (branch), one at a time. The branch must stay under 16.7 ms, or within 20% of main if main is already slower.
  - A delivery looks as it did before. No script errors.
  - Stop the dev server.
- [ ] **Step 2:** Fix what it shows, with a failing test first where the rule is testable. Commit.
