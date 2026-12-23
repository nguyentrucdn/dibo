# New Enemies, Round 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rammer, Rocket truck, Shield tower, Splitter, Boom bug and Beetle join the solo fights, Breakthrough's frogs jump and spiders shoot webs, and monsters come to Survival.

**Architecture:** Each behaviour is a small module of pure step functions over plain data. Machines plug into `stepEnemies`; monster tricks are shared by `breakthrough.ts` and `battle.ts`. New kinds are only ever spawned by the solo modes' own lists, so deliveries and matches keep theirs exactly.

**Tech Stack:** TypeScript strict, Phaser 3.90, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-23-dibo-new-enemies-design.md`

## Global Constraints

- Deliveries and matches never spawn a new kind; `src/net/` isn't touched. The random numbers they draw stay in the same order.
- Machines: Rammer 3 hp, 11 m/s, revs 1 s within 40 m, charges 45 m at 32 m/s, stalls 2 s. Rocket truck 4 hp, range 70 m, every 6 s; rocket 15 m/s for 6 s, 1 hp. Shield tower 5 hp, 25 m.
- Monsters: Splitter 2 hp, 2.4 m/s, tier 1, into 3 minis (1 hp, 4 m/s, harmless 0.6 s). Boom bug 2 hp, 3.5 m/s, tier 2, fuse 2.5 s within 15 m, blast 6 m, 3 damage. Beetle 4 hp, 2 m/s, tier 2, 120° armour.
- Caps near you (150 m): 2 Rammers, 1 Shield tower.
- First seen: Splitter wave 2 / stage 2; Boom bug wave 3 / stage 3; Beetle wave 3 / stage 4; Rammer stage 2 / 60 s; Rocket truck stage 3 / 120 s; Shield tower stage 4 / 180 s.
- Survival's monsters: first at 45 s, then every 8 s, at most 6 (8 in an IFV or MBT), placed 80–140 m away. Kinds by time as in the spec.
- Enemy counts per wave and stage, and Survival's machine counts, don't change. Existing tests pass unedited, except those listing which kinds a stage, wave or minute has.
- All new numbers live in one table, `NEW` in `src/game/newEnemies.ts`.
- Branch `new-enemies`. Commits end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Don't push. Ask before starting the dev server.

## Decisions the spec leaves open

- A Rammer's charge direction locks when it starts revving, so its painted path never lies.
- A Rammer only revs with a clear line to you (no building between), and hurts only while charging.
- A Rocket turns at 1.2 rad/s, flies over buildings like the other shots, and counts as an enemy shot: it uses the same 1.5 s of safety after a hit.
- A shield protects against everything except EMP, which turns the tower off while it's frozen. Shots at a shielded machine are used up.
- A Boom bug's blast sets off other Boom bugs in reach. Deflect blocks the blast. It never damages machines.
- Popping a Splitter with a blast or a dash still leaves its small ones. They don't drop power-ups.
- Beetle armour blocks your goo only. It turns at 1.2 rad/s.
- Deflecting a charging Rammer pushes it back 6 m and stalls it.

## Review Focus

- A Shield tower destroyed in the same blast as the machines it protects: they're safe from that blast, never half-hurt. Task 3.
- A pile of Boom bugs going off together costs you one heart, not one each. Task 4.
- A wave's last monster is a Splitter: the wave waits for its small ones. Task 6.
- A Rammer relocated ahead of you, or frozen, in the middle of a charge doesn't keep charging. Task 2.
- Survival's map grows while you play: monsters and Rammers must find their way onto newly loaded streets, without a stutter each time a piece arrives. Task 7.
- A webbed player in Breakthrough can still fire, use a skill, and dash free. Task 5.

## Files

| File | Change |
|---|---|
| `src/game/newEnemies.ts` | New: the `NEW` table, when kinds appear, caps |
| `src/game/rammer.ts`, `src/game/rockets.ts` | New: machine behaviours |
| `src/game/monsterTricks.ts` | New: split, fuse, blast, armour |
| `src/game/enemies.ts`, `breakthrough.ts`, `arsenal.ts`, `quests/survival.ts`, `quests/breakthroughQuest.ts`, `quests/types.ts`, `run.ts`, `abilities.ts`, `fx.ts` | Plugging them in |
| `src/game/streetMonsters.ts` | New: how monsters move and fight in the streets, taken out of `breakthrough.ts` and used by Survival too |
| `src/game/battle/battle.ts` | Solo waves |
| `src/render/shooterArt.ts`, `monsterArt.ts`, `src/render/fight/enemyArt.ts` (new) | Art and warnings |
| `src/game/firstMeeting.ts` | New: which tip to show |

---

### Task 1: New kinds, and lists that keep deliveries as they are

**Files:** Create `src/game/newEnemies.ts`, `tests/game/newEnemies.test.ts`. Modify `src/game/enemies.ts`, `src/game/breakthrough.ts`, `src/game/quests/survival.ts`.

**Produces:**

```ts
// enemies.ts
export type EnemyKind = 'turret' | 'catapult' | 'spinner' | 'sniper' | 'zapper' | 'rammer' | 'rocketTruck' | 'shieldTower';
// newEnemies.ts
export const NEW: { rammer; rocketTruck; shieldTower; splitter; mini; boomBug; beetle; nearM: 150 };  // every number above
export const stageMachines: (stage: number) => EnemyKind[];      // Breakthrough
export const survivalMachines: (sec: number) => EnemyKind[];     // Survival
export function roomFor(f: EnemyField, kind: EnemyKind, at: Vec2, except?: Enemy): boolean;
```

- [ ] **Step 1: Write the failing tests:**
  - `deliveries keep their five`: `kindsForLevel(n)` for n = 1–30 never holds a new kind, and `fieldForRun` for a fixed seed gives the same kinds and positions as recorded from main.
  - `stageMachines(1..5)` and `survivalMachines` at 0, 59, 60, 119, 120, 179, 180 s add exactly what the spec's table says, on top of today's.
  - `never more than 2 Rammers or 1 Shield tower within 150 m`: 20 Breakthrough stages (stage 6) and 10 minutes of Survival spawns.
  - `keepNear doesn't move a second Shield tower next to you`.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. A kind without room is swapped for the next one in the list. `SHOOTER_HP` takes its new values from `NEW`.
- [ ] **Step 4:** Full suite and tsc pass. **Step 5:** Commit `New machines: kinds and when they appear`.

### Task 2: The Rammer

**Files:** Create `src/game/rammer.ts`, `tests/game/rammer.test.ts`. Modify `src/game/enemies.ts`, `src/game/run.ts`, `src/game/fx.ts`.

**Produces:**

```ts
// Enemy.ram?: { state: 'drive' | 'rev' | 'charge' | 'stall'; leftSec: number; dir: number; leftM: number; next: number }
export type RamCtx = { target: Vec2; roads: RoadGraph; solid: (p: Vec2) => boolean };
export function stepRammer(e: Enemy, dt: number, c: RamCtx): void;
export function stallRammer(e: Enemy, pushFrom?: Vec2): void;
// stepEnemies(f, dt, player, vel, solid, hull?, ab?, roads?: RoadGraph)
// fx: { k: 'rev'; pos } | { k: 'crunch'; pos }
```

- [ ] **Step 1: Write the failing tests:**
  - `drives the streets towards you` and never through a building; `revs 1 s within 40 m, only with a clear line`.
  - `its direction locks when it starts revving`: you move away and the charge goes where it was painted.
  - `charges 45 m, then stalls 2 s`; `a wall ends the charge and stalls it`, without entering the building at dt 0.1.
  - `a charge that touches your hull hits once`; driving, revving and stalled ones never hurt.
  - `dash: no hit`; `Deflect: pushed back 6 m, stalled, counts as stopped`; `Decoy: it drives at and charges the decoy, which counts one hit`.
  - `frozen or relocated mid-charge, it starts again from driving`.
- [ ] **Steps 2–5:** FAIL, implement, full suite and tsc, commit `The Rammer`.

### Task 3: Rocket truck and Shield tower

**Files:** Create `src/game/rockets.ts`, `tests/game/rockets.test.ts`, `tests/game/shieldTower.test.ts`. Modify `src/game/enemies.ts`, `src/game/abilities.ts`, `src/game/breakthrough.ts`, `src/game/arsenal.ts`, `src/game/quests/survival.ts`, `src/game/fx.ts`.

**Produces:**

```ts
export type Rocket = { id: number; pos: Vec2; dir: number; leftSec: number };   // EnemyField.rockets: Rocket[]
export function stepRockets(rs: Rocket[], dt: number, target: Vec2): void;      // turn and fly
export function shootRocket(f: EnemyField, p: Vec2): boolean;                   // a shot at p destroys one within 2 m
export function shieldOf(f: EnemyField, e: Enemy): Enemy | null;                // the live, unfrozen tower protecting e
// fx: { k: 'rocket'; pos; dir } | { k: 'rocketDown'; pos } | { k: 'shielded'; pos }
```

- [ ] **Step 1: Write the failing tests:**
  - Rockets: `one every 6 s in range, following you, gone after 6 s`; `turns slowly: a sharp turn shakes it off`; `your goo destroys it` in both modes; `one heart, and it's used up`; dash, Deflect (goes back for 3), EMP and Decoy as the spec's table.
  - Shield: `gun, missile, bomb, bounce, dash and the MBT's crush all do nothing to a machine within 25 m`, and work at 26 m or once the tower falls; `towers never protect each other`; `an EMP on the tower opens it for 3 s`; `one bomb that destroys the tower leaves its machines unhurt`.
- [ ] **Steps 2–5:** FAIL, implement (blasts work out who's shielded before dealing any damage), full suite and tsc, commit `Rocket truck and Shield tower`.

### Task 4: Splitter, Boom bug and Beetle in Breakthrough

**Files:** Create `src/game/monsterTricks.ts`, `tests/game/monsterTricks.test.ts`. Modify `src/game/quests/types.ts`, `src/game/battle/battle.ts` (`MONSTERS`, `SKILL_OF` only), `src/game/breakthrough.ts`, `src/render/fight/monsterFx.ts` (`BURST`), `src/render/monsterArt.ts`.

**Produces:**

```ts
// MonsterKind adds 'splitter' | 'mini' | 'boomBug' | 'beetle'.  Monster adds fuse?: number; face?: number; harmlessSec?: number
export function splitInto(m: Monster, nextId: () => number): Monster[];
export function stepFuse(m: Monster, dt: number, target: Vec2): boolean;              // true: blow up now
export function chainBlast<M extends Monster>(first: M, all: readonly M[]): { bugs: M[]; hurt: { m: M; n: number }[] };
export function turnBeetle(m: Monster, target: Vec2, dt: number): void;
export function armourStops(m: Monster, shotDir: Vec2): boolean;
// fx: { k: 'clonk'; pos } | { k: 'bugBlast'; pos }
```

- [ ] **Step 1: Write the failing tests:**
  - `a Splitter leaves three small ones, harmless for 0.6 s`, however it died; `small ones don't split`.
  - `the fuse lights within 15 m and burns 2.5 s`, even if you then leave; EMP pauses it; touching you sets it off.
  - `a blast takes 3 from every monster within 6 m whatever its tier, and sets off other bugs`; `five bugs together cost one heart`; `popping one beyond 6 m costs nothing`; dash and Deflect: no heart lost.
  - `shots at the Beetle's front 120° do nothing; from the side or behind they hurt`; `it can be out-turned at 10 m`.
  - `monsterKindsFor(1..5)` adds the spec's kinds; the counts per stage don't change.
- [ ] **Step 2:** FAIL. **Step 3:** Implement, with simple placeholder-free art for the four new monsters in this task, since the records must be complete: the spec's look, checked by the existing art tests.
- [ ] **Steps 4–5:** Full suite and tsc, commit `Splitter, Boom bug and Beetle`.

### Task 5: Breakthrough's frogs jump and spiders shoot

**Files:** Modify `src/game/breakthrough.ts`, `src/game/quests/breakthroughQuest.ts`, `src/game/abilities.ts`. Test `tests/game/breakthroughTricks.test.ts`.

**Produces:** `BreakState.webs: Web[]`, `BreakState.stuckSec: number`; the quest's `stuck` and `unstick`.

- [ ] **Step 1: Write the failing tests:**
  - `a woken frog jumps every 3 s, up to 25 m, onto open ground`, can't be hit in the air, and hurts within 5 m of its landing.
  - `a spider within 30 m shoots a web every 6 s; it holds you 1.5 s`, during which you can still fire and use a skill; a dash frees you.
  - Deflect and Decoy treat both as in the castle game; EMP clears webs. Sleeping ones do neither.
- [ ] **Steps 2–5:** FAIL, implement by sharing `battle.ts`'s constants and `jumpLanding`, full suite and tsc, commit `Breakthrough: frogs jump, spiders shoot webs`.

### Task 6: Defend the castle, and matches left alone

**Files:** Modify `src/game/battle/battle.ts`. Test `tests/game/battle/newEnemiesCastle.test.ts`.

**Produces:** `wavesFor(mode: BattleMode): typeof WAVES`. `WAVES` itself doesn't change.

- [ ] **Step 1: Write the failing tests:**
  - `solo waves add the Splitter in wave 2, the Boom bug and Beetle in wave 3`; wave sizes don't change.
  - `matches never see one`: co-op and versus, 3 seeds, 5 minutes each, and battles equal those recorded from main.
  - `a wave isn't cleared until a Splitter's small ones are popped`; `one that reaches the wall breaks in`.
  - `a level 1 blaster can't hurt a Boom bug or Beetle, but a bug's blast hurts a brute`; the Beetle's armour; dash, Deflect, EMP and Decoy as in Breakthrough.
- [ ] **Steps 2–5:** FAIL, implement, full suite and tsc, commit `New monsters in Defend the castle`.

### Task 7: Monsters in Survival

**Files:** Create `src/game/streetMonsters.ts`, `tests/game/survivalMonsters.test.ts`. Modify `src/game/breakthrough.ts`, `src/game/arsenal.ts`, `src/game/quests/survival.ts`, `src/game/abilities.ts`, `src/scenes/RunScene.ts` (which monsters it draws and compares), `src/ui/hud.ts` (radar).

**Produces:**

```ts
export type StreetMonster = Monster & { awake: boolean; frozenSec: number };        // today's BMonster
export type StreetCtx = { pos: Vec2; heading: number; speed: number; crushTier: number; invuln: boolean; ab?: Abilities };
export type StreetEvents = { popped: StreetMonster[]; hurtYou: boolean; webbed: boolean };
export function stepStreetMonsters(s: { monsters: StreetMonster[]; webs: Web[]; nextId: number; fx: Fx[] }, dt: number, env: QuestEnv, c: StreetCtx): StreetEvents;
export const survivalMonsters: (sec: number) => MonsterKind[];
// Arsenal gains monsters: StreetMonster[]; webs: Web[]; stuckSec: number; monsterIn: number
```

- [ ] **Step 1: Move Breakthrough's monster loop** into `stepStreetMonsters` with no change in behaviour. Every Breakthrough test passes unedited, and a stage played for 60 s with a fixed seed ends in the same state as before the move. Commit `Street monsters: one module`.
- [ ] **Step 2: Write the failing tests:**
  - `none before 45 s, then one every 8 s, never more than 6, or 8 from the IFV up`; machine spawns for a fixed seed are the same as on main.
  - `survivalMonsters` at 44, 45, 90, 120, 150, 180, 240 and 300 s gives the spec's table.
  - `touching one costs a heart and pops it`; armour blocks it; the last heart drops you back a vehicle.
  - `gun power, a missile and a bomb hurt them`; `a missile picks the nearest enemy of either kind`; `pops count as kills`; tougher ones drop at the machines' rate.
  - `the MBT drives over tier 1 monsters` and only those; webs hold you and a dash frees you; each skill as in Breakthrough.
  - `one left 250 m behind moves up ahead, in view of no false damage or burst`.
  - `when the map grows, monsters use the new streets`; adding a map piece costs under 8 ms of road work in one step on the Hanoi map (best of 3).
- [ ] **Step 3:** FAIL. **Step 4:** Implement. **Step 5:** Full suite and tsc, commit `Monsters come to Survival`.

### Task 8: How they look and sound

**Files:** Create `src/render/fight/enemyArt.ts`. Modify `src/render/shooterArt.ts`, `src/scenes/RunScene.ts`, `src/ui/hud.ts` (rockets on the radar), `src/audio/sfx.ts`. Tests: `tests/render/shooterArt.test.ts` (new, same checks as the monster art), `sfx.test.ts`.

**Produces:** `drawNewEnemies(g, t, f: EnemyField, up: Vec2): void` and `drawMonsterTricks(g, t, monsters: readonly Monster[]): void`, both on the warnings layer (5.6). `SfxName` adds `'rev' | 'hiss' | 'hum' | 'clonk'`.

- [ ] **Step 1:** Write the art and sound tests. Expected: FAIL (tsc for the sounds).
- [ ] **Step 2:** Implement: the Rammer's body turns with its heading and its painted path pulses while revving; rockets with a flame and smoke; the shield bubble and its lines; the bug's blinking fuse and a blast ring; the Beetle's armour arc; a landing shadow for frogs. Use `disc`, not `fillCircle`.
- [ ] **Step 3:** Full suite, tsc and build. Commit `New enemies: art, warnings and sounds`.

### Task 9: First meetings

**Files:** Create `src/game/firstMeeting.ts`, `tests/game/firstMeeting.test.ts`. Modify `src/game/save.ts`, `src/scenes/RunScene.ts`, `src/strings.ts`.

**Produces:** `nextTip(inView: readonly string[], met: readonly string[]): string | null`; `Settings.met?: string[]`; `STRINGS.enemyTip: Record<string, string>` for the six.

- [ ] **Step 1: Write the failing tests:** each new kind is shown once ever; two at once come one after the other, at least 3 s apart; old enemies and `mini` have no tip; a damaged `met` setting loads as empty and keeps the other settings.
- [ ] **Steps 2–5:** FAIL, implement with the existing banner, full suite, tsc and build, commit `A tip the first time you meet an enemy`.

### Task 10: Play-through

- [ ] **Step 1: Ask the user before starting the dev server.** At 390×844 and 1280×800:
  - Screenshot each new enemy, each warning, and each against dash, Deflect, EMP and Decoy.
  - Every warning is visible through smoke and fire, and shows for at least 0.8 s.
  - Survival with 6 monsters and 20 machines at once: readable, and as smooth as below.
  - A shield tower covering a railgun and a rocket truck reads clearly.
  - Frame time against main, back to back, as in the last plan: under main plus 20%.
  - Compare difficulty: the same simple driver plays 20 Survival runs and 20 stage-4 runs on main and on the branch. Report the median time and win rate. The aim: Breakthrough's win rate falls by no more than 30%, and the median Survival run stays over 90 s.
  - A delivery shows none of them. No script errors. Stop the dev server.
- [ ] **Step 2:** Fix what it shows, with a failing test first where the rule is testable. Commit.
