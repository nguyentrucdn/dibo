# Monster skills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In Monster mayhem, computer monsters start closer to the castle, attacker players start and respawn closer, and each attacker look gets one skill on the action button.

**Architecture:**
- The battle simulation (`src/game/battle/battle.ts`) owns the skills: timers on `BattlePlayer`, and a `puddles` list on `Battle`.
- Snapshots carry them (protocol v4).
- Each client applies its own speed changes, through a pure `driveSpeedMul`. The run scene draws the cues and the button's countdown.

**Tech Stack:** TypeScript strict, Phaser 3.90, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-19-dibo-monster-skills-design.md`

## Global Constraints

- Computer monsters spawn 80–160 m from the castle. Attackers spawn and respawn 120–200 m from it.
- `SKILL_COOLDOWN_SEC = 10`.
- Zombie ROAR: radius `ROAR_M = 25`, stun `STUN_SEC = 1.5`.
- Brute CHARGE: `CHARGE_SEC = 2.5`, `CHARGE_SPEED_MUL = 1.6`, a squash costs 2 hearts.
- Ghost VANISH: `VANISH_SEC = 3`.
- Slime GOO: `PUDDLE_R = 8`, `PUDDLE_SEC = 6`, `PUDDLE_SPEED_MUL = 0.5`, at most `MAX_PUDDLES = 8` (the oldest is dropped first).
- `PROTOCOL_VERSION = 4`.
- Solo and co-op behave as before, except for the spawn distances. `PlayerInput.skill` is optional, and the solo fight never sends it.
- No new dependencies and no new image assets.

## Review Focus

- A skill pressed while poofed or recharging does nothing, and the cooldown isn't reset. (Task 1 test.)
- A brute's double squash on a tank with 1 heart knocks it out once. It must not go to negative hearts or knock out twice. (Task 1 test.)
- Respawning clears a running skill (`skillSec = 0`), so a ghost doesn't come back invisible. (Task 1 test.)
- An old snapshot field order: guests must decode the new tuple fields at the right positions. (Task 2 round-trip test.)
- A stunned tank's own client mustn't show fire recoil while the host ignores its shots. (Task 3: `fireLocally` checks `stunSec`.)

---

### Task 1: Battle rules: spawn distances and skills

**Files:**
- Modify: `src/game/battle/types.ts`
- Modify: `src/game/battle/battle.ts`
- Modify: `tests/game/battle/versus.test.ts` (change the 250–400 assertions to 120–200)
- Create: `tests/game/battle/skills.test.ts`
- Modify: `tests/game/battle/coop.test.ts` only if a spawn-distance assertion breaks

**Interfaces:**
- **Produces, types:**
  - `PlayerInput = { pos; heading; fire: boolean; skill?: boolean }`
  - `BattlePlayer` gains `skillCooldownSec: number; skillSec: number; stunSec: number`
  - `Puddle = { pos: Vec2; ttl: number }`
  - `Battle` gains `puddles: Puddle[]`
- **Produces, battle.ts exports:** the constants in Global Constraints, plus:
  - `SKILL_OF: Record<MonsterKind, 'roar' | 'charge' | 'vanish' | 'goo'>`. Only the four attacker looks matter; `king` maps to `'roar'`.
  - `driveSpeedMul(me: BattlePlayer, puddles: Puddle[]): number`:
    - attacker: `ATTACKER_SPEED / MAX_SPEED × (CHARGE_SPEED_MUL if brute and skillSec > 0)`;
    - defender: `PUDDLE_SPEED_MUL` if inside any puddle, else 1.

    It imports `MAX_SPEED` from `../vehicle`.

- [ ] **Step 1: Write failing tests** in `skills.test.ts`. Reuse the helpers (yenv, at, quiet) as `versus.test.ts` builds them, each on a versus battle with one defender `d0` and one attacker `a0`, with the look set by hand.
  - `zombie roar stuns tanks within 25 m for 1.5 s and they can't fire`:
    - d0 is 20 m away, a second defender is 40 m away.
    - After one step with `a0.skill = true`: d0 `stunSec ≈ 1.5`, the far one is 0, and `a0.skillCooldownSec ≈ 10`.
    - d0 holding fire adds no shots until `stunSec` is 0.
  - `brute charge: squash costs 2 hearts while charging, 1 otherwise`.
  - `brute double squash on a 1-heart tank knocks it out once` (hearts end at 0 and `respawnSec` is 5).
  - `ghost vanish: goo passes through for 3 s, then hits again`.
  - `slime goo leaves an 8 m puddle that lasts 6 s; at most 8 puddles`.
  - `skill pressed while recharging or poofed does nothing`. The cooldown stays at its current value, with no new effect.
  - `respawn clears a running skill`.
  - `driveSpeedMul`:
    - charging brute = `ATTACKER_SPEED / MAX_SPEED × 1.6`;
    - defender in a puddle = 0.5, outside = 1.
  - `computer monsters spawn 80–160 m from the castle` (`startBattle`, solo; check each of the 3 starters).
- [ ] **Step 2: Run** `npx vitest run tests/game/battle`. Expected: the new tests FAIL. Then the versus 250–400 tests FAIL once they're changed to 120–200.
- [ ] **Step 3: Implement.**
  - `SAFE_SPAWN_MIN_M = 80, SAFE_SPAWN_MAX_M = 160`, `ATTACKER_MIN_M = 120, ATTACKER_MAX_M = 200`.
  - `newPlayer` zeroes the new timers. `tickTimers` counts them down and ticks puddles' `ttl`, dropping dead ones.
  - New `useSkills(b, inputs)` runs after `applyInputs`: an active attacker with `skill` and cooldown 0 uses `SKILL_OF[look]`.
  - Defenders fire only when `stunSec === 0`.
  - `tickShots` skips ghosts with `skillSec > 0`.
  - `squashTanks` calls `hurtDefender(b, victim, charging ? 2 : 1)`. `hurtDefender` takes a `hearts = 1` argument and knocks out once.
  - `respawn` sets `skillSec = 0`.
  - roar and goo set `skillSec = 0.6`, for the cue only.
- [ ] **Step 4: Run** `npx vitest run tests/game` → PASS. Then `npx tsc --noEmit` → clean.
- [ ] **Step 5: Commit** `feat: attacker monster skills and closer monster spawns`.

### Task 2: Wire format v4

**Files:**
- Modify: `src/net/protocol.ts`
- Modify: `tests/net/protocol.test.ts`
- Plus any test that builds snapshots or players by hand.

**Interfaces:**
- **Consumes:** Task 1 types.
- **Produces:**
  - `inputMsg` carries `skill` (as `skill: true` only when pressed).
  - The input `Msg` gets `skill?: boolean`.
  - The snapshot player tuple appends `skillCooldownSec (up1), skillSec (r1), stunSec (r1)`.
  - The snapshot gains `pd: [x, y, ttl][]` (r1).
  - `DrawnBattle` adds `'puddles'`.
  - `PROTOCOL_VERSION = 4`.

The session must pass `skill` through from a guest's input to the host's `onInput`. Check where `session.ts` builds the `PlayerInput`.

- [ ] **Step 1: Failing tests:**
  - `snapshot round-trips skill timers and puddles`;
  - `inputMsg keeps skill`;
  - `a v3 hello is refused` (if a version test exists, update it to 4).
- [ ] **Step 2: Run** `npx vitest run tests/net` → FAIL.
- [ ] **Step 3: Implement.** Keep the worst-case snapshot under `MAX_MSG_BYTES`: the existing size test must still pass with 8 puddles.
- [ ] **Step 4: Run** `npx vitest run` → PASS. Then `npx tsc --noEmit` → clean.
- [ ] **Step 5: Commit** `feat: protocol v4 carries monster skills`.

### Task 3: Client: button, speed, cues

**Files:**
- Modify: `src/scenes/runMatch.ts`
- Modify: `src/scenes/RunScene.ts`
- Modify: `src/render/playerSprites.ts`
- Modify: `src/strings.ts`
- Modify: `src/net/matchView.ts`
- Modify: `tests/net/matchView.test.ts`

**Interfaces:**
- **Consumes:** `driveSpeedMul`, `SKILL_OF`, the Task 2 view fields.
- **Produces:** `skillButton(me: BattlePlayer | null): string` in `matchView.ts`.
  - It returns `STRINGS.mpSkill[SKILL_OF[look]]` (`'ROAR' | 'CHARGE' | 'VANISH' | 'GOO'`) when ready.
  - It returns `` `${Math.ceil(cooldown)}s` `` while recharging.
  - It returns the skill name when `me` is null.

- [ ] **Step 1: Failing test** `skillButton shows the look's skill name, or seconds left while recharging` in `matchView.test.ts`. Run `npx vitest run tests/net/matchView.test.ts` → FAIL.
- [ ] **Step 2: Implement:**
  - **`skillButton`:** in `matchView.ts`. Replace `mpRoar` with `mpSkill: { roar: 'ROAR', charge: 'CHARGE', vanish: 'VANISH', goo: 'GOO' }`. The attack hint reads: `'Arrows / WASD to drive · Space / button = your skill · touch the castle wall to break in · squash tanks · V = switch view'`.
  - **`runMatch`:**
    - The attacker's `drive.honk` becomes `skill` in the host's own input, and the guest latches it like `fire`.
    - Before driving, set `this.mods.speedMul = driveSpeedMul(me, view.puddles)` (make `mods` non-readonly).
    - `fireLocally` returns false while `me.stunSec > 0`.
  - **`RunScene.updateMatch`:**
    - The label comes from `skillButton(f.me)` for an attacker.
    - In `drawFight`, puddles are drawn first: translucent green blobs, radius `PUDDLE_R`.
    - Draw the cues for every player in `view.players`, including me:
      - zombie with `skillSec > 0`: an expanding ring up to `ROAR_M`;
      - brute charging: an orange dust ring;
      - stunned tank: three small yellow stars circling.
    - A vanished ghost is drawn at alpha 0.3, both for me and in `PlayerSprites.sync`.
- [ ] **Step 3: Run** `npx vitest run` → PASS, `npx tsc --noEmit` → clean, `npm run build` → OK.
- [ ] **Step 4: Browser check.** Open two tabs on the dev server: a versus match with the host as defender and the guest as attacker. Press the skill: the cue shows on both tabs, and the button counts down.
- [ ] **Step 5: Commit** `feat: monster skill button, cues and speed effects`.

### Task 4: Bat, frog and spider

**Files:**
- Modify: `src/game/quests/types.ts` (`MonsterKind` += `'bat' | 'frog' | 'spider'`)
- Modify: `src/game/battle/battle.ts`
- Modify: `src/game/battle/types.ts`
- Modify: `src/net/protocol.ts` (KINDS appended; monster tuple + `air`; `wb` webs)
- Modify: `src/game/vehicle.ts` (`Modifiers.fly?: boolean` ignores buildings and water)
- Modify: `src/render/monsterArt.ts`
- Modify: `src/scenes/runMatch.ts`, `src/scenes/RunScene.ts`, `src/game/run.ts` (a stuck solo tank can't drive)
- Test: `tests/game/battle/newMonsters.test.ts`, `tests/game/vehicle.test.ts`, `tests/net/protocol.test.ts`

**Interfaces:**
- `Monster` gains optional `cd?: number` (s to next skill) and `hop?: { to: Vec2; leftSec: number }`.
- `Battle` gains `webs: Web[]`, where `Web = { pos; dir; leftM }`.
- `BattlePlayer` gains `stuckSec`.
- `jumpLanding(env, from: Vec2, heading: number, maxM: number): Vec2 | null` is exported from battle.ts. It is shared by the computer hop and the player JUMP.
- `canFly(me: BattlePlayer, overSolid: boolean): boolean`: a bat attacker with `skillSec > 0`, or `overSolid` while it is a bat.
- **Player frog:** the host sets `skillSec = JUMP_SEC` on a press. The client, on seeing its own frog's `skillSec` rise from 0, animates its vehicle to `jumpLanding(..., 30)` over `JUMP_SEC`, ignoring input meanwhile. When the frog lands (its skillSec falls back to 0), the host squashes a defender within 5 m.

- [ ] **Step 1: Failing tests:**
  - `bat flies straight over a building to the castle`;
  - `frog hops 25 m every 3 s over a block, and goo misses it mid-air`;
  - `frog landing next to a tank costs a heart and poofs the frog`;
  - `jumpLanding shortens onto open ground, or null`;
  - `spider webs a tank within 30 m every 6 s; a stuck tank has stuckSec 1.5`;
  - `web is stopped by a building`;
  - `attacker spider WEB fires ahead`;
  - `attacker frog squashes a tank on landing`;
  - `vehicle with fly passes through a building`;
  - `snapshot round-trips webs and air`;
  - `waves contain the new kinds`.
- [ ] **Step 2: Run** `npx vitest run` → the new tests FAIL.
- [ ] **Step 3: Implement** to the spec's numbers. Draw the extras with Graphics:
  - a frog in the air is drawn bigger, with a shadow;
  - webs are grey dots trailing a line;
  - a stuck tank gets a web mesh over it;
  - a flying bat gets a shadow.
- [ ] **Step 4: Run** `npx vitest run`, `npx tsc --noEmit` and `npm run build` → all clean. Then do the browser check on solo (all waves) and versus.
- [ ] **Step 5: Commit** `feat: bat, frog and spider monsters`.
