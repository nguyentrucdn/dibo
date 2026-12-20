# War & Sci-fi Effects and Sound Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Road shooters drawn as war/sci-fi machines, with muzzle flashes, glowing projectiles, explosions and synthesized sound effects.

**Architecture:** The game logic records what happened each step as a list of effect events (`fx`) without changing behaviour. RunScene drains that list every frame and turns each event into visuals (`render/effects.ts`, Phaser particles) and sounds (`audio/sfx.ts`, WebAudio synthesis). The shooter bodies and guns are SVG textures (`render/shooterArt.ts`).

**Tech Stack:** TypeScript strict, Phaser 3.90 (particles, additive blend, camera shake), WebAudio, Vitest.

**Spec:** docs/superpowers/specs/2026-12-20-dibo-war-scifi-effects-design.md

## Global Constraints
- No gameplay changes: ranges, timings, hitboxes, damage and telegraph durations stay exactly as they are. All existing tests must pass unchanged.
- No blood or gore. Telegraphs (aim line, landing marker, zap warning) must stay clearly visible above the effects.
- No audio files: all sound is WebAudio synthesis. It is muted until the first input, can be toggled with 🔊/🔇 and the M key, and the choice is saved as `Settings.sound`.
- Smooth with 16 shooters: particles come from pooled, capped emitters, and at most 3 copies of any one sound play at once.

## Review Focus
1. The `fx` list is never drained, e.g. in Survival (it has no tick of its own) or in match runs. It must stay bounded (capped at 64) rather than grow forever.
2. No AudioContext is available (old browsers, tests, sandboxed iframes). Every sound call must be a silent no-op.
3. Shooter sprites for enemies that have gone (destroyed, moved in Survival) must be destroyed, not leaked; restarting a run must not leave old sprites behind.
4. The mute state must survive reloads, and a missing or garbled `sound` setting falls back to on.
5. Effects in the follow view (rotated camera): screen-space vignettes and shakes must still line up.

---

### Task 1: Effect events from the game logic
**Files:** Create `src/game/fx.ts`. Modify `src/game/enemies.ts` and `src/game/breakthrough.ts`. Test: `tests/game/fx.test.ts`.

**Interfaces:**
- Produces:
  - `type Fx = { k: 'fire'; kind: EnemyKind; pos: Vec2; dir: number } | { k: 'land'; pos: Vec2 } | { k: 'zap'; a: Vec2; b: Vec2 } | { k: 'hurt'; pos: Vec2 } | { k: 'shoot'; pos: Vec2; dir: number } | { k: 'pop'; pos: Vec2 } | { k: 'boom'; pos: Vec2 } | { k: 'ding'; pos: Vec2 } | { k: 'block'; pos: Vec2 } | { k: 'pickup'; pos: Vec2 }`
  - `pushFx(list: Fx[], e: Fx): void`, capped at `FX_CAP = 64` (drops the oldest).
  - `EnemyField.fx: Fx[]` and `BreakState.fx: Fx[]`, both starting empty.
- `fire` is pushed once per shot or volley; a turret burst or a spinner wave counts as one event per bullet group.
- `land` is pushed when a melon lands; `zap` when a beam goes live; `hurt` when the player is hit (the field's own hit).
- Breakthrough pushes:
  - `shoot` when the player fires;
  - `pop` when a monster dies;
  - `boom` when a shooter is destroyed;
  - `ding` when a goo shot damages a shooter without destroying it;
  - `block` when the shield absorbs a hit;
  - `pickup` when an item is collected;
  - `hurt` when a monster touches the player.

- [ ] Tests:
  - a turret in range pushes a `fire` with kind `turret`;
  - a landing melon pushes `land`;
  - 100 pushes leave 64;
  - a Breakthrough shot that destroys a sniper (hp 2, power 2 tank) pushes `boom`;
  - picking up an item pushes `pickup`;
  - a hit absorbed by the shield pushes `block`.
- [ ] Run, watch them fail, implement, then run the whole suite: all old tests unchanged and green. Commit.

### Task 2: Sound engine
**Files:** Create `src/audio/sfx.ts`. Modify `src/game/save.ts` (`Settings.sound?: boolean`, cleaned to a boolean that defaults to true). Test: `tests/audio/sfx.test.ts`.

**Interfaces:**
- Produces:
  - `type SfxName = 'turret' | 'mortar' | 'whistle' | 'blast' | 'pew' | 'railCharge' | 'rail' | 'zapCharge' | 'zap' | 'plasma' | 'pop' | 'boom' | 'clank' | 'shield' | 'ding' | 'pickup' | 'beep' | 'fanfare' | 'sad'`
  - `distanceGain(d: number): number` returns 1 up to 30 m, falls linearly to 0.15 at 150 m, and stays at 0.15 beyond.
  - `class Sfx { constructor(ctxFactory?: () => AudioContext | null); unlock(): void; setMuted(m: boolean): void; muted: boolean; play(name: SfxName, gain?: number): void }`. At most `MAX_VOICES = 3` of one name play at once. A missing AudioContext means every call is a no-op.
  - `sfx`: the shared instance.
- [ ] Tests:
  - the `distanceGain` values at 0, 30, 90, 150 and 500 m;
  - play with a null context does not throw;
  - with a fake context, a 4th simultaneous play of `turret` is skipped;
  - muted means nothing plays;
  - the `Settings.sound` round-trip, and garbage falls back to true.
- [ ] Synthesis is the builder's call within the spec: oscillators and filtered noise with gain envelopes. Commit.

### Task 3: Shooter art
**Files:** Create `src/render/shooterArt.ts`. Test: extend `tests/render/scooterArt.test.ts`.

**Interfaces:**
- Produces:
  - `SHOOTER_ART: Record<EnemyKind, { base: string; gun?: string }>`: SVG strings, 128×128 for the base and 128×32 for the gun, facing +x. The zapper has no gun.
  - `shooterTexture(kind, part: 'base' | 'gun'): string`.
- [ ] Test: every SVG parses as XML with an `<svg` root, and every kind except the zapper has a gun. Commit.

### Task 4: Effects renderer
**Files:** Create `src/render/effects.ts`. Modify `src/ui/hud.ts` (a red vignette flash, the 🔊 button).

**Interfaces:**
- Produces `class Effects { constructor(scene: Phaser.Scene); muzzle(pos, dir, color); explosion(pos, big: boolean); scorch(pos); sparks(pos, color); plasmaPop(pos); shockwave(pos); update(dt); destroy() }`.
- Uses one particle texture made at runtime (a soft white dot) and pooled emitters. Scorch marks are kept to the 12 most recent and fade over 8 s.
- `HudScene.flashHurt()` and `HudScene.setSound(on: boolean)`. The HUD emits a `'sound'` event when the button is tapped.
- [ ] No unit test (pure rendering). Verified in Task 6. Commit.

### Task 5: RunScene integration
**Files:** Modify `src/scenes/RunScene.ts` and `src/ui/hud.ts`.
- [ ] **Shooters:**
  - Replace the Graphics bodies with image pairs (base and gun) kept per enemy id; destroy the images when the enemy goes.
  - The gun turns toward the player; the sniper's gun follows its aim.
  - A Breakthrough shooter flashes white when hit, and smokes and sparks at 1 hp left.
- [ ] **Projectiles (Graphics, additive where it glows):**
  - turret bolts: orange tracers with trails;
  - drone pellets: cyan orbs;
  - sniper rounds: white-blue streaks.
  - The mortar shell flies along an arc with a smoke trail, over a red reticle whose ring closes as it comes down.
  - The sniper laser thickens on lock, the same as now.
  - The zap is a jagged arc that is redrawn every frame.
  - The player's goo becomes green plasma bolts.
- [ ] **Events:** drain `quest.enemies.fx` and `quest.breakthrough.fx` every frame:
  - `fire`: muzzle flash plus the kind's sound, with distance gain;
  - `land`: explosion, shockwave, scorch, blast sound, and a camera shake if within 8 m of the player;
  - `zap`: zap sound;
  - `hurt`: sparks, `flashHurt`, clank, a small shake;
  - `boom`: a big explosion, scorch, the boom sound, a shake;
  - `pop`: plasma pop and the pop sound;
  - `ding`, `block` and `pickup`: their sounds.
  - The railgun charge sound plays when an aim starts; the zap charge sound when the warning starts. Detect both by diffing `aim`/`zap` from undefined to set.
- [ ] **Everyday sounds:** a beep on the action button outside combat modes; the fanfare on a successful finish; the sad tune on a failed one.
- [ ] Unlock audio on the first input. The 🔊 button and the M key toggle sound and save `Settings.sound`.
- [ ] Typecheck and the whole suite. Commit.

### Task 6: Browser check and review
- [ ] Use the dev-only `__dibo` handle to check:
  - each shooter kind firing;
  - a shell landing;
  - a shooter destroyed in Breakthrough;
  - a hit on the player;
  - the follow view;
  - mute;
  - frame time with 16 shooters.
- [ ] Final review on the most capable model; fix Critical and Important findings test-first.
