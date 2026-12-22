# Survival Arsenal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Survival becomes a fight you grow into. You climb a vehicle ladder (scooter → car → IFV → MBT), shoot back with an upgradable gun plus missiles and bombs, and collect 10-second boosts.

**Architecture:**
- **State and logic:** `src/game/arsenal.ts` holds all of Survival's combat state and rules as plain data, with pure steps, tested headless.
- **Survival quest** (`src/game/quests/survival.ts`): stores `q.arsenal`, calls the arsenal each tick, and scales the shooters.
- **Input:** RunInput gains a SPECIAL press and a SWAP (long press).
- **RunScene:** draws the arsenal and switches the vehicle art mid-run.
- **HUD:** gets a SPECIAL button and boost chips.
- **Shared with Breakthrough:** constants and drawing only (`SHOOTER_HP`, `SHOTS_AT`, `cooldownFor`, the `BShot` shape, `drawShotsAndPoofs`, the fx kinds). Breakthrough's code paths are not edited.

**Tech Stack:** TypeScript strict, Phaser 3.90, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-21-dibo-survival-arsenal-design.md`

## Global Constraints

- Survival only. Breakthrough, Battle, deliveries and matches are unchanged, and the existing Breakthrough tests pass unedited.
- Tiers:

  | Tier | Hearts | Speed × | Gun power | Fire rate × | Crush tier |
  |---|---|---|---|---|---|
  | scooter | 3 | 1.25 | 1 | 0.8 | 0 |
  | car | 4 | 1.15 | 1 | 1 | 0 |
  | ifv | 6 | 0.9 | 2 | 0.7 | 0 |
  | mbt | 9 | 0.7 | 3 | 1.4 | 1 |

- Upgrade: next tier, with hearts full. At 0 hearts above the scooter, drop back one tier with hearts full. At 0 hearts on the scooter, the run ends (`'defeated'`).
- Gun level 1–4, using `SHOTS_AT` and `cooldownFor` × the tier's fire rate.
- Missile: homes in on the nearest shooter within 80 m; 6 damage in a 6 m blast.
- Bomb: dropped behind you; goes off after 1.5 s, or when a shooter is within 3 m; 8 damage in a 12 m blast.
- SPECIAL fires missiles first when you hold both. A long press of 0.4 s swaps the loaded special. Ammo is capped at 9 each; an ammo crate gives +3.
- Items:
  - repair: +1 heart, up to the tier's maximum;
  - weapon: gun level +1, up to 4;
  - missiles: +3; bombs: +3;
  - upgrade: next tier;
  - boosts `armour`, `speed` (×1.4) and `rapid` (fire rate ×2), each 10 s. Picking up the same boost again restarts its timer at 10 s.
- Drops: 40% chance from a destroyed shooter. Weights: repair 25, weapon 20, missiles 15, bombs 15, armour 10, speed 8, rapid 7. The same weights are used for a street item every 20 s, 80–200 m from you.
- Upgrade crate:
  - placed 100–200 m away once you have spent 75 s at the current tier;
  - only one out at a time, and none on the MBT;
  - pointed at by a goal arrow;
  - the 75 s clock restarts on every tier change, up or down.
- Scaling: shooter cap = `MAX_SHOOTERS + 3 × tierIndex`; new shooters get `SHOOTER_HP[kind] + tierIndex` hp.
- Score: stars and success stay time-based. Coins = `floor(sec / 2) + 2 × kills`. Best times stay the same.
- Copy:
  - vehicle names: `Scooter`, `Car`, `IFV`, `MBT`;
  - upgrade banner: `${name}!`;
  - drop-back banner: `Lost the ${from} — back to a ${to}`.
- Keyboard: Space = FIRE (hold), X = SPECIAL (tap), hold X 0.4 s = swap.
- Branch `survival-arsenal`, started from `endless-map`. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- Losing the last heart while the armour boost is active must not cost a heart or drop back a tier. Covered by a Task 1 test.
- Several hits in one frame at 1 heart in the IFV: exactly one drop back, to the car with 4 hearts, not two. Covered by a Task 1 test (`hurt` with the field's invulnerability).
- A missile fired with no shooter in range flies straight and expires, without crashing on an empty list. Covered by a Task 2 test.
- A blast that kills several shooters at once: each counts as a kill and rolls its own drop. Covered by a Task 2 test.
- The SPECIAL press with empty ammo does nothing and doesn't swap. Covered by a Task 2 test.

---

### Task 1: Arsenal state, ladder, items and boosts

**Files:**
- Create: `src/game/arsenal.ts`
- Test: `tests/game/arsenal.test.ts`

**Interfaces:**
- Produces:
  - `type TierId = 'scooter' | 'car' | 'ifv' | 'mbt'`
  - `TIERS: TierId[]`
  - `SURVIVAL_TIERS: Record<TierId, { name: string; hearts: number; speed: number; power: number; fireMul: number; crushTier: number }>`
  - `type ArsItemKind = 'repair' | 'weapon' | 'missiles' | 'bombs' | 'armour' | 'speed' | 'rapid' | 'upgrade'`
  - `type ArsItem = { id: number; kind: ArsItemKind; pos: Vec2 }`
  - `type Boosts = { armour: number; speed: number; rapid: number }` (seconds left)
  - `type Missile = { pos: Vec2; dir: Vec2; leftM: number }`
  - `type Bomb = { pos: Vec2; fuse: number }`
  - `type Arsenal`:
    - `tier: number` (index into TIERS), `hearts: number`, `gun: number` (1–4);
    - `missiles: number`, `bombs: number`, `special: 'missiles' | 'bombs'`;
    - `boosts: Boosts`, `tierSec: number`, `streetIn: number`;
    - `items: ArsItem[]`, `shots: BShot[]`, `missileList: Missile[]`, `bombList: Bomb[]`, `poofs: Poof[]`;
    - `fireCd: number`, `kills: number`, `nextId: number`, `seed: number`, `fx: Fx[]`;
    - `banner: { text: string; sec: number } | null`.
  - `newArsenal(seed: number): Arsenal`: scooter, 3 hearts, gun 1, no ammo, special `'missiles'`, `streetIn` 20.
  - `hurtArsenal(a: Arsenal, pos: Vec2): 'ok' | 'dropped' | 'dead'`: armour blocks it (pushes a `block` fx). Otherwise −1 heart; at 0 hearts, drops back a tier or is dead.
  - `setTier(a: Arsenal, tier: number): void`: hearts full, `tierSec` 0, sets the banner.
  - `pickUp(a: Arsenal, kind: ArsItemKind): void`
  - `tickBoosts(a: Arsenal, dt: number): void`
  - `arsenalMods(a: Arsenal): { speedMul: number; grip: number }`: speed = tier speed × (1.4 if the speed boost is active); grip 1.
  - `DROP_WEIGHTS: [ArsItemKind, number][]` (in the order above), `rollItem(r: number): ArsItemKind`
  - `BOOST_SEC = 10, UPGRADE_AFTER_SEC = 75, AMMO_CAP = 9, AMMO_PER_ITEM = 3`

- [ ] **Step 1: Write the failing tests**:
  - `starts on a scooter with 3 hearts and gun 1`.
  - `tiers match the table`: `SURVIVAL_TIERS.ifv` toEqual `{name:'IFV',hearts:6,speed:0.9,power:2,fireMul:0.7,crushTier:0}`, and mbt hearts 9, crushTier 1.
  - `upgrade item moves up a tier with full hearts`: at hearts 1, `pickUp('upgrade')` gives tier 1 and hearts 4, and the banner text is `'Car!'`.
  - `upgrade on the MBT does nothing`.
  - `losing the last heart above the scooter drops back with full hearts`: on the IFV with 1 heart, `hurtArsenal` returns `'dropped'`, with tier 1, hearts 4, and banner `'Lost the IFV — back to a Car'`.
  - `losing the last heart on the scooter is dead`.
  - `armour blocks hits`: `pickUp('armour')`, then `hurtArsenal` returns `'ok'` and the hearts are unchanged. After `tickBoosts(a, 10.01)`, a hit costs a heart.
  - `picking up a boost again restarts it at 10 s, it doesn't add`: pickUp speed, tick 6, pickUp speed again; `boosts.speed` is 10.
  - `speed boost multiplies by 1.4`: `arsenalMods` on the scooter is 1.25, and 1.75 with the boost.
  - `repair stops at the tier's hearts`, `gun stops at 4`, `ammo stops at 9`.
  - `rollItem follows the weights`: `rollItem(0)` is `'repair'`, `rollItem(0.999)` is `'rapid'`, `rollItem(0.25)` is `'weapon'` (the weights sum to 100).
  - `tier change restarts the 75 s clock`.

- [ ] **Step 2: Run** `npx vitest run tests/game/arsenal.test.ts`.

  Expected: FAIL, module not found.

- [ ] **Step 3: Implement** `src/game/arsenal.ts` (state and these functions only).

- [ ] **Step 4: Run** `npx vitest run tests/game/arsenal.test.ts`.

  Expected: PASS.

- [ ] **Step 5: Commit**: `Survival arsenal: vehicle ladder, items and boosts`.

### Task 2: Combat: gun, missiles, bombs, kills and drops

**Files:**
- Modify: `src/game/arsenal.ts`; `src/game/fx.ts` (add `{ k: 'blast'; pos: Vec2; r: number }` and `{ k: 'launch'; pos: Vec2; dir: number }`)
- Test: `tests/game/arsenal.test.ts`

**Interfaces:**
- Consumes: Task 1; `EnemyField`, `SHOOTER_HP` (breakthrough.ts), `SHOTS_AT`, `cooldownFor` (battle.ts), `surfaceAt`.
- Produces:
  - `type ArsCtx = { pos: Vec2; heading: number; fire: boolean; special: boolean; swap: boolean }`
  - `stepCombat(a: Arsenal, f: EnemyField, dt: number, env: QuestEnv, ctx: ArsCtx): void`:
    - fires the gun: shots at 40 m/s with a 60 m range; damage = tier power; cooldown = `cooldownFor(gun) × fireMul`, halved by `rapid`;
    - flies the shots in ≤1 m steps; a shot stops at a building, or hits a shooter within 3 m;
    - SPECIAL fires the loaded special. If it's empty, it falls back to the other kind; if both are empty, nothing happens;
    - SWAP toggles `special`, only when you hold both kinds;
    - steps the missiles: 50 m/s, turning toward the nearest shooter within 80 m at up to 4 rad/s, with an 80 m range. A missile explodes on contact within 3 m, on a building, or at the end of its range;
    - steps the bombs (fuse, or proximity);
    - blasts damage every shooter within the radius;
    - a kill gives `kills += 1`, a `boom` fx, and a 40% drop with `rollItem`.
  - `MISSILE_DMG = 6, MISSILE_R = 6, MISSILE_SEEK_M = 80, BOMB_DMG = 8, BOMB_R = 12, BOMB_FUSE_SEC = 1.5, BOMB_TOUCH_M = 3`

- [ ] **Step 1: Write the failing tests.** Use a straight-road map like `tests/game/vehicle.test.ts`, and shooters placed with `addEnemy`:
  - `the gun kills a turret ahead and counts it`: a turret with hp 3, 20 m ahead; holding fire for 2 s gives `kills` 1, and the turret is gone.
  - `IFV shots do 2 damage`: one shot on an hp-3 turret leaves hp 1.
  - `rapid halves the cooldown`: count the shots over 1 s with and without the boost; with the boost it is ≥ 1.8×.
  - `a missile homes onto a shooter off to the side`: a shooter 40 m away at 60° off the heading; after SPECIAL and 3 s, it is dead, and `missiles` dropped by 1.
  - `a missile with no target flies straight and expires`: no shooters; after 3 s, `missileList` is empty and there's no throw.
  - `a bomb blows up after 1.5 s and hits everything within 12 m`: 3 shooters at 5, 10 and 14 m behind; drop a bomb at the vehicle's position. After 1.6 s: the 5 m and 10 m ones are dead, the 14 m one is alive, and `kills` is 2.
  - `a bomb goes off early when a shooter is within 3 m`.
  - `SPECIAL with no ammo does nothing; SWAP needs both kinds`.
  - `missiles first, then bombs when missiles run out`.
  - `kills drop items about 40% of the time`: 200 seeded kills give between 60 and 100 drops.

- [ ] **Step 2: Run** `npx vitest run tests/game/arsenal.test.ts`.

  Expected: the new tests FAIL.

- [ ] **Step 3: Implement** `stepCombat` and the fx kinds.

- [ ] **Step 4: Run** `npx vitest run`.

  Expected: all PASS, Breakthrough's tests included.

- [ ] **Step 5: Commit**: `Survival arsenal: gun, missiles, bombs, kills and drops`.

### Task 3: Survival quest uses the arsenal

**Files:**
- Modify:
  - `src/game/quests/survival.ts`;
  - `src/game/quests/types.ts` (`QuestState.arsenal?: Arsenal`; `TickCtx` gains `special?: boolean; swap?: boolean`);
  - `src/game/run.ts` (`RunInput` gains `special: boolean; swap: boolean`, passed to `tick`; the Survival `mods` come through `def.mods`).
- Test: `tests/game/quests/survival.test.ts`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces:
  - `survival.mods(q)` = `arsenalMods(q.arsenal!)`.
  - `survival.tick`:
    - `ctx.shot` → `hurtArsenal`, and `'dead'` → `q.over = 'defeated'`;
    - `stepCombat`; pickups within 5 m (`PICKUP_R`); `tickBoosts`;
    - the street item every 20 s, 80–200 m away (`roadsideSpot`);
    - the upgrade crate once `tierSec ≥ 75`, when none is out and the tier is below the MBT, 100–200 m away;
    - spawns up to `MAX_SHOOTERS + 3·tier`, with hp `SHOOTER_HP[kind] + tier`;
    - crushing: at the MBT, a shooter touching the hull at more than `CRUSH_SPEED` is destroyed and counts as a kill.
  - `survival.result`: coins = `floor(sec/2) + 2·kills`; one extra line, `STRINGS.survivalKills(n)` = `` `Destroyed ${n} shooters` ``.
  - `survival.hud`: the badge is the hearts, then ` · ${tier name}`.
  - `goalArrows` (run.ts) points at the upgrade crate when one is out (role `'upgrade'`).
  - `RunInput` callers that build inputs by hand (tests, net) get `special: false, swap: false`.

- [ ] **Step 1: Write the failing tests** in survival.test.ts:
  - `starts on a scooter with 3 hearts` (the `q.arsenal`).
  - `a shot costs a heart; the last one on the scooter ends the run`.
  - `in a car, the last heart drops you to the scooter instead of ending`.
  - `a street item appears about every 20 s, 80–200 m away`: tick 41 s standing still; there are ≥ 2 items, all within [80, 200] m.
  - `an upgrade crate appears after 75 s, only one at a time, none on the MBT`.
  - `shooters get +1 hp and the cap +3 per tier`.
  - `coins add 2 per kill`.
  - `existing survival tests still pass` (the spawn timing is unchanged).

- [ ] **Step 2: Run** `npx vitest run tests/game/quests/survival.test.ts`.

  Expected: the new tests FAIL.

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit`.

  Expected: all PASS.

- [ ] **Step 5: Commit**: `Survival fights back: arsenal in the quest, scaling and score`.

### Task 4: Controls and HUD

**Files:**
- Modify: `src/input/controls.ts`, `src/ui/hud.ts`, `src/strings.ts`
- Create: `src/input/specialPress.ts` (pure tap/hold logic)
- Test: `tests/input/specialPress.test.ts`

**Interfaces:**
- Produces:
  - `specialPress(state: { downSec: number | null; swapped: boolean }, down: boolean, dt: number): { state; special: boolean; swap: boolean }`:
    - released before 0.4 s → `special`;
    - held to 0.4 s → `swap`, once per hold, and no `special` on release.
  - `Controls`:
    - a second touch button, left of FIRE (radius 28), shown only when `setSpecial(text: string | null, enabled: boolean)` passes non-null text;
    - `read` returns `special`/`swap` from the X key or that button.
  - `HudScene.setBoosts(list: { icon: string; sec: number }[])`: chips such as `🛡 7s`, right-aligned under the travel chip.
  - `HudScene.banner(text: string)`: a centred banner that fades after 1.5 s.

- [ ] **Step 1: Write the failing tests** for `specialPress`:
  - a tap gives special;
  - a 0.5 s hold gives one swap and no special;
  - a hold held 2 s still gives only one swap.

- [ ] **Step 2: Run** `npx vitest run tests/input/specialPress.test.ts`.

  Expected: FAIL.

- [ ] **Step 3: Implement** `specialPress`, the `Controls` button and key, the HUD chips and banner, and the strings (`special: (icon: string, n: number) => \`${icon}×${n}\``).

- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit`.

  Expected: all PASS.

- [ ] **Step 5: Commit**: `SPECIAL button, boost chips and banner`.

### Task 5: Drawing, vehicle swap, sound; wire it up

**Files:**
- Modify:
  - `src/render/vehicleArt.ts`: add `IFV_SVG`, a long six-wheeled armoured body with a small turret, in the existing style. Register it as texture `'ifv'` in RunScene's preload.
  - `src/scenes/RunScene.ts`:
    - `shooting` includes `survival`;
    - each frame: `setSpecial` from the arsenal (icon `🚀`/`💣` with its count, or dimmed `🚀×0`); `setBoosts`; a banner when `a.banner` changes;
    - `setRide(tier)` switches the visible art: scooter → the scooter body, car → `VEHICLE_TEXTURE.sports`, ifv → `'ifv'`, mbt → the tank container. It is called at create and whenever the tier changes;
    - `drawArsenal(g, t, a)`: item discs (reuse the Breakthrough item disc style; new icons for missiles, bombs, armour, speed, rapid and upgrade); shots through `drawShotsAndPoofs`; missiles as orange rockets with a fading smoke trail; bombs as dark discs with a blinking fuse; an aura ring while armour is on;
    - fx `blast` uses the boom effect scaled by `r / 6`; `launch` plays a sound.
  - `src/audio/sfx.ts`: add `'launch'`; upgrade plays `'fanfare'`; drop-back plays `'sad'`.
  - `src/ui/hud.ts` (the arrow role `'upgrade'` icon `🔧`).
- Test: none headless beyond Tasks 1–4; a browser check.

- [ ] **Step 1: Implement**, then run `npx vitest run && npx tsc --noEmit && npm run build`.

  Expected: all PASS, and the build succeeds.

- [ ] **Step 2: Browser check.** Ask before starting `npm run dev`. With Playwright and `window.__dibo`, in Survival:
  1. fire at a turret until it is destroyed;
  2. give the arsenal missiles and bombs and use SPECIAL;
  3. set `tierSec` to 75 and drive to the crate (it becomes a car);
  4. take hits to 0 hearts (it drops back to the scooter);
  5. take screenshots of each vehicle and of the boost chips.

  Expected: each works, and nothing overlaps the controls on a 390×844 viewport.

- [ ] **Step 3: Commit**: `Survival arsenal: art, missiles and bombs on screen, vehicle swaps`.
