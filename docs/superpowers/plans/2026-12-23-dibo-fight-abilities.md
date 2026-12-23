# Dash and Skills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Defend the castle (solo), Breakthrough and Survival get a Dash and one skill chosen before the run: Deflect, EMP or Decoy.

**Architecture:** `src/game/abilities.ts` holds the numbers, the state (`q.abilities`, plain data) and the shared rules. `stepRun` handles presses, dash driving and timers. Each mode's step function reads the state through an optional last parameter, so leaving it out (matches, deliveries) means today's behaviour exactly.

**Tech Stack:** TypeScript strict, Phaser 3.90, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-23-dibo-fight-abilities-design.md`

## Global Constraints

- Only quests `fight`, `breakthrough` and `survival` have `q.abilities`. Matches, deliveries, races, taxi and pup are unchanged.
- Dash: 0.35 s at 45 m/s, recharge 5 s, 2 damage once per enemy per dash, whatever its toughness.
- Deflect: 0.6 s, 3 damage per bounced shot, 10 m throw, recharge 8 s (4 s if it stopped something).
- EMP: 25 m, 3 s freeze (`king` 1 s), recharge 15 s. Decoy: 5 s, 30 m chase, pops after 3 hits, recharge 15 s.
- Recharge counts from the press. If Dash and Deflect are both active, Dash wins (the shot passes through).
- Every number lives in the `ABILITY` table. Enemy numbers don't change.
- Keys: Z = dash, C = skill. Buttons: 26 px radius, centred 88 px from FIRE, dash directly left, skill directly above. SPECIAL stays at (−62, −62).
- Existing tests pass unedited, except those that spell out hint text or a `BtSave`.
- Work on branch `fight-abilities`. Commits end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Don't push. Ask before starting the dev server.

## Decisions the spec leaves open

- **After a dash** you continue at your vehicle's top road speed, or stop dead if a wall ended it. Without this you'd coast on from 45 m/s for another 60 m or so.
- **A wall ends a dash** only when it's head-on. A glancing touch slides along it, as normal driving does.
- **EMP cancels** a railgun's aim, a pylon's beam and a drone's burst. A shell in the air vanishes if its landing spot is inside the circle.
- **Frozen monsters** still hurt if you drive into them, as the ice-cream van's do today.
- **Bounced shots** fly at 60 m/s to the nearest shooter within 80 m. If there's none, they vanish.
- **Decoy hits:** each shot, shell, beam or web counts as one. Monster contact counts at most once a second.

## Review Focus

- Deflect with your back to the castle: the thrown monster must not land on the wall and lose the game. Task 4.
- A slow phone (100 ms frames): the dash covers the same distance and doesn't go through walls. Task 1.
- EMP while a railgun is aiming or a beam is burning: nothing may fire or burn while frozen. Task 2.
- One monster hugging the decoy must not pop it in three frames. Tasks 3 and 4.
- Z or C pressed in a delivery or a match does nothing. Tasks 1 and 4.

## Files

| File | Change |
|---|---|
| `src/game/abilities.ts` | New: table, state, presses, timers, shared rules |
| `src/game/vehicle.ts`, `src/game/run.ts` | Dash driving, presses, timers |
| `src/game/enemies.ts` | Immunity, bouncing, decoy aiming |
| `src/game/breakthrough.ts`, `src/game/arsenal.ts`, `src/game/quests/{breakthroughQuest,survival,fight,types}.ts`, `src/game/battle/battle.ts` | Mode rules |
| `src/game/save.ts`, `src/game/breakthroughTrip.ts` | Remembering the skill |
| `src/scenes/SkillScene.ts` | New: "Pick a skill" |
| `src/input/buttonSpots.ts` | New: button positions, pure |
| `src/input/controls.ts`, `src/ui/keyHint.ts`, `src/strings.ts` | Buttons, keys, hints |
| `src/render/abilityArt.ts` | New: drawing, called by `RunScene` |

---

### Task 1: Ability state and the dash

**Files:** Create `src/game/abilities.ts`, `tests/game/abilities.test.ts`. Modify `src/game/fx.ts`, `src/game/vehicle.ts`, `src/game/run.ts`, `src/game/quests/types.ts`, `src/game/quests/fight.ts`.

**Interfaces — Produces:**

```ts
// abilities.ts
export type SkillId = 'deflect' | 'emp' | 'decoy';
export const SKILL_IDS: SkillId[];
export const DEFAULT_SKILL: SkillId;                       // 'deflect'
export const isSkill: (v: unknown) => v is SkillId;
export const ABILITY = {
  dash: { sec: 0.35, speed: 45, recharge: 5, damage: 2 },
  deflect: { sec: 0.6, damage: 3, throwM: 10, bounceSpeed: 60, seekM: 80, recharge: 8, rechargeHit: 4 },
  emp: { r: 25, freezeSec: 3, bossSec: 1, recharge: 15 },
  decoy: { sec: 5, chaseM: 30, hits: 3, touchEverySec: 1, recharge: 15 },
};
export type Decoy = { pos: Vec2; heading: number; leftSec: number; hits: number; touchCd: number };
export type Bounce = { pos: Vec2; target: number };        // target: Enemy id
export type Abilities = {
  skill: SkillId; dashSec: number; dashCd: number; dashHits: string[];
  deflectSec: number; stopped: boolean; skillCd: number;
  decoy: Decoy | null; bounces: Bounce[]; fx: Fx[];
};
export const newAbilities: (skill: SkillId) => Abilities;
export const dashing: (ab?: Abilities) => boolean;         // dashSec > 0
export const deflecting: (ab?: Abilities) => boolean;      // deflectSec > 0 and not dashing
export function pressDash(ab: Abilities, pos: Vec2, heading: number): boolean;   // false while recharging
export function pressSkill(ab: Abilities, q: QuestState, pos: Vec2, heading: number): boolean;
export function tickAbilities(ab: Abilities, dt: number): void;
export const rechargeShare: (ab: Abilities) => { dash: number; skill: number };  // 0 just used … 1 ready
// types.ts: QuestState.abilities?: Abilities;  QuestEnv.skill?: SkillId;  QuestDef.unstick?(q: QuestState): void
// vehicle.ts: Modifiers.dash?: number
// run.ts: RunInput gains dash?: boolean; ability?: boolean
// fx.ts: { k: 'dash'; pos; dir } | { k: 'deflect'; pos } | { k: 'bounce'; pos } | { k: 'emp'; pos; r } | { k: 'decoy'; pos } | { k: 'decoyPop'; pos }
```

- [ ] **Step 1: Write the failing tests.** Use an open road map with one building, as in `enemies.test.ts`, and drive through `startRun`/`stepRun`:
  - `only the three fighting quests get abilities`: defined for `fight`, `breakthrough`, `survival`; undefined for `classic`, `taxi`, `pup`, `race`. `env.skill = 'emp'` gives `skill === 'emp'`; unset gives `'deflect'`.
  - `a dash covers about 16 m whatever the vehicle or frame time`: distance is 15–16.5 m at dt 1/60, 1/30 and 0.1, for Survival tiers 0 and 3, from a standstill.
  - `a dash ignores the stick and the street's pull`: heading is unchanged with `steer: 1` held.
  - `after a dash you're back at top speed, not coasting`: `speed <= MAX_SPEED * speedMul` on the first step after it ends.
  - `a wall ends the dash free of charge`: head-on at dt 0.1 the position never enters the building; then `dashSec === 0`, `speed === 0`, `wobbleSec === 0`, with `timeLeftSec` down only by elapsed time (`fight`) and hearts unchanged.
  - `the map edge ends it too`: same checks at the world edge.
  - `recharges 5 s from the press`: a second press at 4.9 s does nothing; one at 5.1 s dashes.
  - `dashing frees a webbed tank`: `fight` with `players[0].stuckSec = 1.5`; press; it moves over 10 m and `stuckSec === 0`.
  - `a delivery ignores both presses`: two `classic` runs with the same seed, one pressing both every step, are deeply equal after 60 steps.
- [ ] **Step 2:** Run `npx vitest run tests/game/abilities.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement.**
  - `stepVehicle` with `mods.dash`: speed is exactly that value, steer and street assist are skipped, no surface cap; a bump returns speed 0 and no wobble.
  - `stepRun`: handle presses first (dash also calls `def.unstick`), before the `stuck` check. In the vehicle sub-steps, move by `min(step, dash time left)`. A dash bump sets `dashSec = 0` and never counts as a crash.
  - Call `tickAbilities` once at the end of `stepRun`, so an ability is active for the whole frame it's pressed in. Treat `dashSec` under 1e-6 as 0. When the dash ends without a wall, set speed to `MAX_SPEED * speedMul`.
  - `pressSkill` here only handles recharge, `deflectSec`, dropping the decoy and pushing fx. EMP's effect comes in Task 2.
  - `rechargeShare` for a Deflect that stopped something is measured against 4 s.
- [ ] **Step 4:** Run the file, then `npx vitest run` and `npx tsc --noEmit`. Expected: all pass.
- [ ] **Step 5:** Commit `Abilities: state and the dash`.

### Task 2: Road shooters against the abilities

**Files:** Modify `src/game/abilities.ts`, `src/game/enemies.ts`, `src/game/run.ts`, `src/game/quests/types.ts`. Test `tests/game/abilitiesShooters.test.ts`.

**Interfaces — Consumes:** Task 1. **Produces:**

```ts
// enemies.ts: ab is a new optional last parameter
stepEnemies(f, dt, player, vel, _solid, hull?, ab?: Abilities): { hit: boolean }
// abilities.ts
export function noteStopped(ab: Abilities, pos: Vec2): void;   // Deflect stopped something: first time takes 4 s off skillCd; pushes 'bounce'
export function hitDecoy(ab: Abilities): void;                 // third hit removes it and pushes 'decoyPop'
export function stepBounces(ab: Abilities, f: EnemyField, dt: number): Enemy[];  // shooters reached this step
// types.ts: Monster.stunSec?: number   (EMP: doesn't move while > 0)
```

- [ ] **Step 1: Write the failing tests:**
  - `dashing: bolts, shells and beams do nothing`: each kind that would hit gives `hit: false`, `invulnSec === 0`, and the bolt is still in `f.bullets`.
  - `Deflect bounces a bolt and a shell to the nearest shooter`: one `bounces` entry each, aimed at the nearer of two shooters; `stepBounces` returns that shooter once.
  - `Deflect blocks a beam`: no hit, no bounce, `stopped === true`.
  - `recharge drops to 4 s once, however much it stops`: three stops in one use leave `skillCd` at 4 minus the time since the press.
  - `Dash wins over Deflect`: with both active the bolt passes and `stopped === false`.
  - `a bounced shot whose shooter is gone finds another, or vanishes if there's none within 80 m`.
  - `EMP freezes shooters within 25 m for 3 s`: one at 24 m gets `frozenSec === 3`, one at 26 m is untouched; a bullet and a shell landing inside vanish, ones outside stay.
  - `EMP stops an aiming railgun and a burning beam`: `aim`, `zap` cleared and `burst === 0`; nothing fires or hits for 2.9 s while you stand in the line.
  - `EMP freezes monsters`: `stunSec` 3 for a slime and 1 for a `king`, in both `q.fight` and `q.breakthrough`; webs inside are gone.
  - `shooters in range of the decoy fire at it`: the bolt's direction is toward the decoy; a shooter out of the decoy's range but in yours still aims at you.
  - `the decoy pops on the third hit`, and `it's gone after 5 s`.
- [ ] **Step 2:** Run the file. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Each shooter picks its target: the decoy if it's in that shooter's range (velocity 0), else you.
  - Shots check your body first, then the decoy's (`hullAt(decoy.pos, decoy.heading)`). A beam counts one decoy hit per firing.
  - `pressSkill` for EMP acts on `q.enemies`, `q.breakthrough` and `q.fight`, whichever exist. Frozen shooters get `cd = max(cd, 1)`.
  - `run.ts` passes `s.quest.abilities` to `stepEnemies`.
- [ ] **Step 4:** Run the file, then the full suite and tsc. Expected: all pass.
- [ ] **Step 5:** Commit `Abilities: shooters, Deflect, EMP and Decoy`.

### Task 3: Breakthrough and Survival

**Files:** Modify `src/game/abilities.ts`, `src/game/breakthrough.ts`, `src/game/arsenal.ts`, `src/game/quests/breakthroughQuest.ts`, `src/game/quests/survival.ts`. Test `tests/game/abilitiesModes.test.ts`.

**Interfaces — Consumes:** Tasks 1–2. **Produces:**

```ts
// abilities.ts
export function dashTouch(ab: Abilities, key: string): boolean;   // true the first time this dash meets key ('e' + id shooter, 'm' + id monster)
export function throwBack(m: Monster, from: Vec2, blocked: (p: Vec2) => boolean): void;  // up to 10 m in 1 m steps, stops before blocked; sets next = -1
export function touchDecoy(ab: Abilities): void;                  // monster contact: hitDecoy at most once per second
export const chasesDecoy: (ab: Abilities | undefined, p: Vec2) => Vec2 | null;   // decoy position if within 30 m of p
// arsenal.ts: export damageShooter(a, f, e, n)   (today's private `damage`)
// breakthrough.ts: BreakCtx.abilities?: Abilities
```

- [ ] **Step 1: Write the failing tests:**
  - Breakthrough:
    - `a dash through a brute takes 2 hp once and costs nothing`: hp 6 → 4 over the whole dash; hearts and shield unchanged; the brute survives.
    - `a dash kill counts like a gun kill`: a slime dies, `zaps` +1. A 2 hp shooter dies too.
    - `Deflect throws a touching monster 10 m and spares you`, stopping short of a building; bats are thrown over it.
    - `a bounced shot does 3 damage`: a 3 hp turret dies and counts.
    - `monsters within 30 m go for the decoy; one at 31 m comes for you`; sleeping ones within 30 m wake.
    - `one monster hugging the decoy takes over 2 s to pop it`, and isn't removed itself.
    - `a stunned monster doesn't move`, then moves again after 3 s.
  - Survival:
    - `a dash hits a shooter once for 2`; `a kill by dash or bounce goes through killShooter` (`kills` +1).
    - `no heart is lost to a bolt in the middle of a dash`.
- [ ] **Step 2:** Run the file. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Breakthrough: move the damage branches of the goo loop into `hurtMonster(b, m, n)` and `hurtShooter(b, f, e, n)`, used by goo, dash and bounces.
  - A dash touches a shooter within 1.6 m of the hull (Survival's `CRUSH_REACH_M`) and a monster by `monsterTouches`. Hopping frogs are skipped.
  - Vehicles that crush still crush while dashing; check that first.
- [ ] **Step 4:** Run the file, then the full suite and tsc. Expected: all pass, with the Breakthrough and arsenal tests unedited.
- [ ] **Step 5:** Commit `Abilities in Breakthrough and Survival`.

### Task 4: Defend the castle, and matches left alone

**Files:** Modify `src/game/battle/battle.ts`, `src/game/quests/fight.ts`. Test `tests/game/battle/abilities.test.ts`.

**Interfaces — Consumes:** Tasks 1–3. **Produces:** `stepBattle(b, dt, env, inputs, ab?: Abilities)`. Only `fight.ts` passes `ab`.

- [ ] **Step 1: Write the failing tests** (the `quiet()` yard from `fight.test.ts`):
  - `a dash hurts a brute at blaster level 1`: hp 6 → 4, hearts unchanged. `The king loses 2, not all`.
  - `a dash kill goes through zap`: `zaps` +1, and a zombie drops a ⚡.
  - `webs pass a dashing tank and stop at Deflect`: `stuckSec === 0` both times; only Deflect removes the web and shortens the recharge.
  - `Deflect throws a touching monster, and a frog landing on you`: neither costs a heart.
  - `Deflect never throws a monster onto the castle`: tank between monster and castle and the other way round; `over === false` and the distance to the castle stays above `r + WALL_M`.
  - `monsters within 30 m of the decoy chase it, others head for the castle`; `spiders spit at the decoy`; `a web that hits it counts`.
  - `one monster hugging the decoy takes over 2 s to pop it`.
  - `stunned monsters stay put`: bat, spider (no web), and a frog in mid-hop.
  - `matches ignore it all`: two co-op and two versus battles with the same seed, one of each fed inputs with extra `dash: true, ability: true`, are deeply equal after 300 steps; no monster ever has `stunSec`.
- [ ] **Step 2:** Run the file. Expected: FAIL.
- [ ] **Step 3: Implement.** Pass `ab` to `tickWebs`, `moveMonsters`, `flyHop` and `touchTanks`. For `throwBack`, `blocked` is a building or water (not for bats) or within `castle.r + WALL_M + 1` of the castle.
- [ ] **Step 4:** Run the file, then the full suite and tsc. Expected: all pass, with every existing battle and net test unedited.
- [ ] **Step 5:** Commit `Abilities in Defend the castle`.

### Task 5: Picking and remembering the skill

**Files:** Create `src/scenes/SkillScene.ts`. Modify `src/game/save.ts`, `src/game/breakthroughTrip.ts`, `src/scenes/menuModel.ts`, `src/scenes/QuestScene.ts`, `src/scenes/BreakthroughScene.ts`, `src/scenes/RunScene.ts`, `src/main.ts`, `src/strings.ts`. Tests: `save.test.ts`, `breakthroughTrip.test.ts`, `menuModel.test.ts`.

**Interfaces — Consumes:** `SkillId`, `isSkill`, `DEFAULT_SKILL`, `QuestEnv.skill`. **Produces:**

```ts
// save.ts: Settings.skill?: SkillId            (unknown values are dropped on load)
// breakthroughTrip.ts: BtSave = Carry & { visited; next; skill: SkillId }
startBtTrip(vehicle, rng, cityIds, skill: SkillId = DEFAULT_SKILL): BtSave
// menuModel.ts: export const needsSkill: (c: QuestChoice) => boolean      ('fight' and 'survival')
// SkillScene (key 'skill'), started with
export type SkillData = { quest: 'fight' | 'survival'; group: GroupId; target?: 'current' } | { vehicle: VehicleId };
```

- [ ] **Step 1: Write the failing tests:**
  - `the skill is kept in settings`: round-trips; `skill: 'laser'` loads as undefined and keeps the other settings.
  - `a trip keeps its skill from stage to stage`: through `afterStage` and `retryRun`.
  - `a trip saved before skills loads with Deflect`: `cleanBtSave` without `skill`, and with an unknown one, returns `skill: 'deflect'` rather than undefined.
  - `needsSkill` is true for `fight` and `survival`, false for every other choice.
- [ ] **Step 2:** Run the three files. Expected: the new tests FAIL.
- [ ] **Step 3: Implement the saving and `needsSkill`.** Run again. Expected: PASS.
- [ ] **Step 4: Build `SkillScene`** with `pickerLayout(H, 3)` and `tapGuard`, styled like `QuestScene`. The last choice is highlighted.
  - Copy: title `Pick a skill`. Cards: `🪞 Deflect` / `Bounce shots back at the shooters and shove monsters away.`; `⚡ EMP` / `Freeze everything around you for 3 seconds.`; `🎭 Decoy` / `Drop a fake of yourself for enemies to chase.`
  - Picking saves `skill` (and `quest`, if there is one) to settings, then starts `run` for `target: 'current'`, `cities` otherwise. With a `vehicle`, it writes a new trip and starts `breakthrough`.
  - Back and ESC return to the screen you came from (`quest` with the same data, or `breakthrough` with `{ pick: true }`), with nothing saved. ENTER picks the highlighted card. Resizing redraws.
- [ ] **Step 5: Connect it.** `QuestScene.go` goes to `skill` when `needsSkill(choice)`; the vehicle picker goes to `skill` instead of starting the trip. `RunScene` sets `env.skill` from the trip, or from settings for everything else. Next run and Travel don't ask.
- [ ] **Step 6:** Run the full suite, tsc and `npm run build`. Expected: all pass.
- [ ] **Step 7:** Commit `Pick a skill before fighting`.

### Task 6: Buttons, keys and hints

**Files:** Create `src/input/buttonSpots.ts`, `tests/input/buttonSpots.test.ts`. Modify `src/input/controls.ts`, `src/ui/keyHint.ts`, `src/ui/hud.ts`, `src/strings.ts`, `src/scenes/RunScene.ts`, `tests/ui/keyHint.test.ts`.

**Interfaces — Produces:**

```ts
export type Spot = { x: number; y: number; r: number };
export function buttonSpots(W: number, H: number): Record<'fire' | 'special' | 'dash' | 'skill', Spot>;
// Controls
setAbilities(a: { icon: string; dash: number; skill: number } | null): void;   // recharge shares 0–1; null hides both
```

- [ ] **Step 1: Write the failing tests:**
  - `the four buttons never overlap, and stay on screen`: every pair is at least the sum of the radii apart, at 390×844, 360×640, 844×390 and 1280×800.
  - `they clear the street name and the radar`: on phones, dash and skill end above `H − 57`, and stay right of x = 108.
  - `dash is 88 px left of FIRE, skill 88 px above`; FIRE and SPECIAL are where they are now.
  - `the solo fighting hints name Z and C`, in both views. `The match hint doesn't`: `STRINGS.fightHint` and `fightFollowHint` have no `Z = dash`.
- [ ] **Step 2:** Run both files. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Buttons stop the press reaching the joystick (dash overlaps its area on phones) and queue a tap shorter than a frame. `read()` returns `dash` and `ability` as one-frame presses; a press while recharging is dropped, not saved up.
  - Each has a ring that fills clockwise and alpha 0.45 until ready. Dash's icon is 💨.
  - The solo hints are new strings with `Z = dash · C = skill`, because `hud.renderMatch` shares `fightHint`.
  - `RunScene.update` calls `setAbilities` from `q.abilities` and `rechargeShare`; matches and other quests pass null.
- [ ] **Step 4:** Run the full suite, tsc and build. Expected: all pass.
- [ ] **Step 5:** Commit `Dash and skill buttons`.

### Task 7: Look, sound and a real play-through

**Files:** Create `src/render/abilityArt.ts`. Modify `src/scenes/RunScene.ts`, `src/audio/sfx.ts`, `tests/audio/sfx.test.ts`.

**Interfaces — Produces:** `drawAbilities(g: Phaser.GameObjects.Graphics, t: number, ab: Abilities, me: Vec2): void`; `SfxName` gains `'dash' | 'emp' | 'decoy'`.

- [ ] **Step 1:** Extend the sfx test so the three new names play without error. Run it. Expected: FAIL.
- [ ] **Step 2: Implement.**
  - `playFx` also drains `q.abilities.fx`: dash = whoosh and streaks; bounce = ring flash and the `shield` sound; emp = blue ring spreading to 25 m; decoyPop = poof and `pop`.
  - The decoy is a see-through copy of whatever you're driving, flickering in its last second. Bounced shots are drawn like bright bolts.
  - Monsters with `stunSec` get Breakthrough's ice tint and ring, in the castle too. Guns turn to the decoy when they aim at it.
- [ ] **Step 3:** Run the full suite, tsc and build. Expected: all pass. Commit `Abilities: look and sound`.
- [ ] **Step 4: Ask the user before starting the dev server.** Then check with Playwright at 390×844 with touch, and at 1280×800:
  - Pick each skill once, across the three modes. Back, Next run and a saved Breakthrough trip behave as in Task 5.
  - Screenshot the buttons in Survival with SPECIAL showing: nothing overlaps the street name or the radar.
  - Dash into a wall and through a shooter; fire each skill beside enemies; the console has no errors.
  - Joystick held with one finger while tapping dash with another: both work.
  - A delivery and a match with friends show neither button.
  - Stop the dev server afterwards.
- [ ] **Step 5:** Commit any fixes, each with a failing test first where the rule is testable.
