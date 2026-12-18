# Dibo Quests (Milestone 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the hard-wired single-order run with a quest plug-in system, port Classic onto it unchanged, add Batch run and Combo chain, and add a quest picker.

**Architecture:** A run's quest-specific parts (stops, clock, counters, scoring, HUD text) move into `QuestState` + a `QuestDef` plug-in per kind (`src/game/quests/`), mirroring the chaos `ChaosDef` pattern. `run.ts` keeps vehicle, chaos, fog, mood and bumps, and asks the plug-in what arriving at a stop means. All quest logic is pure and Phaser-free; its random state lives in the quest state.

**Tech Stack:** TypeScript (strict), Phaser 3.90, Vite, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-dibo-quests-design.md`

## Global Constraints

- Classic must play **identically**: total time = `pickupTimeFor(start→pickup)` + `timeLimitFor(pickup→dropoff)`; `scoreRun` scoring; 25% featured dropoffs with fact cards; fog, chaos, saves unchanged.
- Quest state is **plain data** (no Phaser objects, no functions); quest logic is **pure** (no `Math.random`, no clocks); stops have **stable ids**; stops may be **added during a run**.
- Old saves and settings (without the new fields) must load.
- Game logic stays in `src/game/` without Phaser imports; UI strings live in `src/strings.ts`; English UI.
- Works on phone (tap/joystick, small screens) and desktop; follow view (rotated camera) keeps working.
- Run start stays fast (no noticeable added start-up time).
- Batch: 3 drops (4 from level 4), each ≥ 200 m from the pickup and ≥ 100 m apart; relax 200/100 → 100/50 → none, then fewer drops (min 2), then fall back to Classic with a results note. Clock = `pickupTimeFor(start→pickup)` + `batchTimeFor(route)`, `batchTimeFor(d) = clamp(round(d/4 + 40), 90, 480)`, route = straight-line nearest-neighbour tour pickup → drops. 10 coins per drop when delivered; stars + `scoreRun` bonus only when all drops are delivered.
- Combo: next pickup 150–400 m from the player (else anywhere on the map; else the chain ends "No more orders around here"); dropoff ≥ 300 m from that pickup; per-order timer `comboTimeFor(d) = clamp(round(d/4 + 20), 40, 240)` with d = to-pickup + pickup-to-drop; multiplier = order number in the chain, cap ×10; coins per delivery `10 × mult + ceil(seconds left on that order)`, ×1.5 (rounded) if package mood ≥ 70; mood resets to 100 per order; stars by chain: 1★ ≥ 1, 2★ ≥ 4, 3★ ≥ 8; chaos rolled per order with start times from that order's start, unstarted events of the previous order dropped, active ones carry on.
- Settings gain `quest: 'classic' | 'batch' | 'combo' | 'surprise'` (default `classic`); save gains `bestChain?: Record<cityId, number>`.

## Review Focus

1. Sparse maps (small Anywhere places): Batch and Combo must never throw on start or mid-run; they degrade as the spec says. Pinned in Tasks 2 and 3 with a POI-poor map.
2. Long Combo chains: hazards must not pile up (unstarted chaos dropped each order). Pinned in Task 3 (chaos count bounded after 10 deliveries).
3. Batch dropoffs must not count before the pickup, and reaching two stops in one frame must not skip or double-count. Pinned in Tasks 1 and 2.
4. Old saves/settings (from today's builds) keep loading, and the view setting survives when the quest choice is written. Pinned in Task 4.
5. Several arrows in follow view: each arrow's angle must be world angle + camera rotation, like today's single arrow. Pinned in Task 1 (`goalArrows` angles) plus the browser check in Task 7.

---

### Task 1: Quest core + Classic plug-in + generic run loop

**Files:**
- Create: `src/game/quests/types.ts`, `src/game/quests/common.ts`, `src/game/quests/classic.ts`, `src/game/quests/index.ts`
- Modify: `src/game/run.ts`, `src/game/chaos/select.ts` (offset param), `src/scenes/RunScene.ts`, `src/ui/hud.ts` (only what's needed to compile against the new API; multi-arrow UI is Task 5), `src/map/places.ts` (`checkPlayable` keeps using `createOrder`)
- Test: `tests/game/run.test.ts` (rewritten against the new API), `tests/game/quests/classic.test.ts`, `tests/game/hanoi.smoke.test.ts`

**Interfaces:**
- Produces (in `src/game/quests/types.ts`):
  ```ts
  export type QuestKind = 'classic' | 'batch' | 'combo';
  export type Stop = { id: string; role: 'pickup' | 'dropoff'; poi: Poi; target: Vec2;
    status: 'waiting' | 'active' | 'done'; num: number /* 1-based label for arrows; 0 = none */ };
  export type QuestState = {
    kind: QuestKind; stops: Stop[]; timeLeftSec: number; totalTimeSec: number;
    over: false | 'complete' | 'timeout' | 'exhausted';
    seed: number;                       // rng state, advanced by takeRng
    counters: Record<string, number>;   // quest-specific numbers (chain, coins, …)
    note?: string;                      // e.g. Batch fell back to Classic
  };
  export type QuestEnv = { map: MapData; index: SpatialIndex; featured: ReadonlySet<string>; level: number };
  export type ArriveEffect = { resetMood?: boolean; newChaosWindowSec?: number };
  export type QuestResult = { success: boolean; stars: 0 | 1 | 2 | 3; coins: number; lines: string[]; factPoiId?: string; chain?: number };
  export interface QuestDef {
    kind: QuestKind;
    start(env: QuestEnv, seed: number): { quest: QuestState; start: Vec2 };
    onArrive(q: QuestState, stop: Stop, env: QuestEnv, ctx: { pos: Vec2; packageMood: number }): ArriveEffect;
    result(q: QuestState, packageMood: number): QuestResult;
    hud(q: QuestState): { task: string; badge?: string };
  }
  ```
- Produces (in `common.ts`): `takeRng(q: QuestState): Rng` (rng from `q.seed`, then advances `q.seed`); `chooseStart(env, rng, firstTarget: Vec2): Vec2` (today's start rule: a reachable POI ≥ 150 m from the first target, else nearest drivable point to the first road point); `stopFor(env, poi, role, id, num): Stop | null` (target via `poiTarget`, featured allowance when `env.featured.has(poi.id)`); `dist(a: Vec2, b: Vec2): number`.
- Produces (in `index.ts`): `QUESTS: Record<QuestKind, QuestDef>`.
- Produces (in `run.ts`):
  ```ts
  export type RunState = { quest: QuestState; vehicle: Vehicle; elapsedSec: number; packageMood: number;
    chaos: ChaosEvent[]; chaosStarted: boolean[]; bumpCooldownSec: number; fog: Fog };
  export function startRun(env: QuestEnv, fog: Fog, seed: number, kind: QuestKind): RunState;
  export function stepRun(s: RunState, input: RunInput, dtSec: number, env: QuestEnv): RunState;
  export const isOver = (s: RunState) => s.quest.over !== false;
  export function activeStops(s: RunState): Stop[];
  export function goalArrows(s: RunState): { angle: number; distM: number; role: Stop['role']; num: number }[]; // active stops, nearest first, max 4
  ```
  `poiTarget`, `ARRIVE_M`, `CRASH_SPEED` stay exported from `run.ts`. `finishRun`, `goalArrow`, `Phase` are removed (scoring moves to `QuestDef.result`).
- Produces (in `chaos/select.ts`): `pickChaos(map, rng, level, windowSec, defs = CHAOS_DEFS, offsetSec = 0)`: start times become `offsetSec + windowSec × (0.1 + 0.6 × r)`.

- [ ] **Step 1: Rewrite `tests/game/run.test.ts` against the new API (Classic) and add the generic-loop tests**

Keep every existing behaviour test, translated (`r.phase === 'toPickup'` → the pickup stop is active; `r.targets.pickup` → `stop('pickup').target`; `r.timeLeftSec` → `r.quest.timeLeftSec`; `finishRun`+`scoreRun` → `QUESTS.classic.result(r.quest, r.packageMood)`). Add:
```ts
const env = { map, index, featured: new Set<string>(), level: 1 };
const newRun = (seed = 1) => startRun(env, createFog(map), seed, 'classic');
const stop = (r: RunState, id: string) => r.quest.stops.find(s => s.id === id)!;

it('classic starts with only the pickup active and the full classic clock', () => {
  const r = newRun(3);
  expect(stop(r, 'pickup').status).toBe('active');
  expect(stop(r, 'dropoff').status).toBe('waiting');
  const d1 = Math.hypot(stop(r, 'pickup').target.x - r.vehicle.pos.x, stop(r, 'pickup').target.y - r.vehicle.pos.y);
  const d2 = Math.hypot(stop(r, 'pickup').poi.pos.x - stop(r, 'dropoff').poi.pos.x, stop(r, 'pickup').poi.pos.y - stop(r, 'dropoff').poi.pos.y);
  expect(r.quest.totalTimeSec).toBe(timeLimitFor(d2) + pickupTimeFor(d1));
});
it('a waiting stop cannot be reached', () => {
  let r = newRun(3); r.quest.stops.forEach(s => { if (s.id === 'dropoff') r.vehicle.pos = { ...s.target }; });
  r = stepRun(r, idle, 1 / 60, env);
  expect(stop(r, 'dropoff').status).toBe('waiting');
  expect(isOver(r)).toBe(false);
});
it('goalArrows: one per active stop, angle and distance from the scooter', () => {
  const r = newRun(3); const p = stop(r, 'pickup').target;
  r.vehicle.pos = { x: p.x - 100, y: p.y };
  expect(goalArrows(r)).toEqual([{ angle: 0, distM: 100, role: 'pickup', num: 0 }]);
});
it('same seed, same run (quest logic is deterministic)', () => {
  expect(JSON.stringify(newRun(9).quest)).toBe(JSON.stringify(newRun(9).quest));
});
```
In `tests/game/quests/classic.test.ts`: reaching pickup then dropoff → `over === 'complete'`; running out of time → `over === 'timeout'` and `result().success === false`, `coins === 0`; `result()` on a completed run equals `scoreRun({ delivered: true, timeLeftSec, timeLimitSec: totalTimeSec, packageMood })` in stars and coins; `factPoiId` is the dropoff id when the dropoff is featured, else undefined; `hud()` task is `STRINGS.pickupAt(name)` then `STRINGS.deliverTo(name)`.
Update `tests/game/hanoi.smoke.test.ts` to the new `startRun(env, fog, seed, 'classic')` and stop targets.

- [ ] **Step 2: Run the tests and see them fail**

Run: `npx vitest run tests/game`
Expected: FAIL (cannot find `src/game/quests/…`, `startRun` signature mismatch).

- [ ] **Step 3: Implement the quest types, `common.ts`, `classic.ts`, `index.ts`, and the generic `run.ts`**

`stepRun` keeps today's vehicle sub-stepping, crash/cooldown, chaos update and fog reveal, then:
1. subtract `dt + penalty` from `s.quest.timeLeftSec` (floor 0);
2. for each stop with `status === 'active'` within `ARRIVE_M`, in stop-array order: call `QUESTS[kind].onArrive`, apply its `ArriveEffect` (reset mood to 100; on `newChaosWindowSec`, drop chaos events not yet started, keep started ones, append `pickChaos(map, takeRng(quest), level, window, CHAOS_DEFS, s.elapsedSec)` and extend `chaosStarted`); stop processing once `quest.over` is set;
3. if not over and `timeLeftSec <= 0`, set `over = 'timeout'`.
Classic's `start` reproduces today's `startRun` (the `createOrder` call with the featured set, `chooseStart`, total clock); the starting heading (along the street, toward the first active stop) stays in `startRun`. Classic's `onArrive`: pickup → done, dropoff → active; dropoff → done, `over = 'complete'`.
Update `RunScene`/`HudScene` minimally: use `startRun(env, …, 'classic')`, `isOver`, `goalArrows(s)[0]` for the existing single arrow, `QUESTS[kind].hud(q).task` for the task line, and `QUESTS[kind].result` in `finish()` (fact card = `ctx.facts[factPoiId]`).

- [ ] **Step 4: Run all tests and the type check**

Run: `npm test && npx tsc --noEmit`
Expected: all tests pass; no type errors.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "refactor: quest plug-in system with Classic ported unchanged"
```

---

### Task 2: Batch run

**Files:**
- Create: `src/game/quests/batch.ts`
- Modify: `src/game/quests/index.ts`, `src/game/orders.ts` (export `batchTimeFor`), `src/strings.ts`
- Test: `tests/game/quests/batch.test.ts`

**Interfaces:**
- Consumes: Task 1 types, `takeRng`, `chooseStart`, `stopFor`, `pickupTimeFor`, `scoreRun`.
- Produces: `batch: QuestDef`; `batchTimeFor(routeM: number): number`; `nnTourLength(from: Vec2, pts: Vec2[]): number`. Stop ids `pickup`, `drop1`…`dropN` (num 1…N). Counters: `delivered`, `coins`, `drops`.
- Strings: `batchPickup(name, n)` → `Pick up ${n} orders at ${name}`, `batchDelivered(done, n)` → `${done}/${n} delivered`, `batchFallback` → `Too few places here for a batch: played Classic instead.`

- [ ] **Step 1: Write the failing tests**

```ts
const env = { map, index, featured: new Set<string>(), level: 1 };
it('3 drops at level 1, 4 from level 4', () => {
  expect(QUESTS.batch.start(env, 1).quest.stops.filter(s => s.role === 'dropoff')).toHaveLength(3);
  expect(QUESTS.batch.start({ ...env, level: 4 }, 1).quest.stops.filter(s => s.role === 'dropoff')).toHaveLength(4);
});
it('drops are ≥ 200 m from the pickup and ≥ 100 m apart when the map allows', () => { /* seeds 0..19 on the Hanoi map */ });
it('drops wait until the pickup is reached, then all become active', () => { /* onArrive(pickup) */ });
it('drops can be delivered in any order; 10 coins each as delivered', () => { /* deliver drop3 then drop1 */ });
it('clock = pickupTimeFor(start→pickup) + batchTimeFor(nearest-neighbour route)', () => {});
it('batchTimeFor clamps to 90..480', () => { expect(batchTimeFor(0)).toBe(90); expect(batchTimeFor(1800)).toBe(480); expect(batchTimeFor(800)).toBe(240); });
it('all delivered: stars and bonus from scoreRun, coins = 10×N + scoreRun coins', () => {});
it('timeout after 2 of 3: success false, 0 stars, coins = 20, line "2/3 delivered"', () => {});
it('fact card = first delivered featured drop', () => {});
it('sparse map: relaxes spacing, then 2 drops, then falls back to Classic with a note — never throws', () => {
  // map with 3 reachable shops clustered within 80 m → 2+ drops with relaxed spacing or classic fallback
  // map with exactly 2 POIs → kind === 'classic' and note === STRINGS.batchFallback
});
it('hud: "Pick up 3 orders at X", then a ✓/◻ checklist of drop names', () => {});
```

- [ ] **Step 2: Run to see them fail**

Run: `npx vitest run tests/game/quests/batch.test.ts`
Expected: FAIL (`QUESTS.batch` undefined).

- [ ] **Step 3: Implement `batch.ts`**

Pickup from reachable shop/food/market POIs; drops picked with the 25%-featured rule per drop (`rng() < FEATURED_SHARE` and a featured candidate meets spacing). Relaxation order (200/100) → (100/50) → (0/0) at full count, then repeat with count − 1, down to 2; if still impossible, return `QUESTS.classic.start(env, seed)` with `quest.note = STRINGS.batchFallback`. The hud checklist joins drop names in `num` order with `✓`/`◻`.

- [ ] **Step 4: Run the tests**

Run: `npm test && npx tsc --noEmit`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: batch run quest"
```

---

### Task 3: Combo chain

**Files:**
- Create: `src/game/quests/combo.ts`
- Modify: `src/game/quests/index.ts`, `src/game/orders.ts` (export `comboTimeFor`), `src/strings.ts`
- Test: `tests/game/quests/combo.test.ts`, `tests/game/run.test.ts` (chaos-per-order behaviour through `stepRun`)

**Interfaces:**
- Consumes: Task 1 (`ArriveEffect`, `takeRng`, `stopFor`, `chooseStart`), `FEATURED_SHARE`.
- Produces: `combo: QuestDef`; `comboTimeFor(d: number): number`; `comboCoins(mult: number, secondsLeft: number, mood: number): number`; `comboStars(chain: number): 0|1|2|3`. Stop ids `p1`,`d1`,`p2`,`d2`, … (num 0). Counters: `chain`, `coins`, `order` (current order number). `start` returns the first order's window as the run's chaos window (Task 1's `startRun` rolls chaos with `quest.totalTimeSec`, unchanged). `onArrive(dropoff)` returns `{ resetMood: true, newChaosWindowSec: <new order timer> }`, or sets `over = 'exhausted'` when no next order exists.
- Strings: `comboBadge(mult, chain)` → `×${mult} · chain ${chain}`, `comboLine(chain, best)` → `Chain ${chain} · best ${best}`, `newBest` → `New best!`, `noMoreOrders` → `No more orders around here`.

- [ ] **Step 1: Write the failing tests**

```ts
it('comboTimeFor clamps 40..240', () => { expect(comboTimeFor(0)).toBe(40); expect(comboTimeFor(400)).toBe(120); expect(comboTimeFor(5000)).toBe(240); });
it('delivering spawns the next order with a fresh timer; next pickup 150–400 m away when possible', () => {});
it('multiplier = order number, capped at ×10', () => {
  // deliver n orders via onArrive (pickup then dropoff), then read the badge of the next order
  // n = 0 → '×1 · chain 0', n = 1 → '×2 · chain 1', n = 12 → '×10 · chain 12'
});
it('coins per delivery = 10×mult + ceil(left), ×1.5 rounded when mood ≥ 70', () => {
  expect(comboCoins(3, 12.2, 50)).toBe(43); expect(comboCoins(3, 12.2, 80)).toBe(65);
});
it('stars by chain: 0→0, 1→1, 4→2, 8→3', () => { expect([0, 1, 3, 4, 7, 8].map(comboStars)).toEqual([0, 1, 1, 2, 2, 3]); });
it('timeout ends the chain: success iff ≥ 1 delivered; result.chain = deliveries', () => {});
it('no reachable next order: over = "exhausted", line includes STRINGS.noMoreOrders', () => {});
it('if nothing lies 150–400 m away, the next pickup comes from anywhere on the map', () => {});
```
In `run.test.ts` (through `stepRun` with the combo quest):
```ts
it('combo: mood resets each order; unstarted chaos is dropped, started chaos carries on', () => {});
it('combo: after 10 deliveries chaos stays bounded (≤ 3 new + those still active)', () => {});
```

- [ ] **Step 2: Run to see them fail**

Run: `npx vitest run tests/game/quests/combo.test.ts tests/game/run.test.ts`
Expected: FAIL (`QUESTS.combo` undefined).

- [ ] **Step 3: Implement `combo.ts`**

Next order: candidate pickups = reachable shop/food/market POIs not used by the current order, 150–400 m from `ctx.pos`, else all; dropoff by the 25%-featured rule, then any reachable POI ≥ 300 m from the pickup. Mark the delivered stops `done`, append the new pair (pickup `active`, dropoff `waiting`), reset `timeLeftSec`/`totalTimeSec` to `comboTimeFor(d)`, `counters.order += 1`. Coins are added at each delivery using the mood passed in `ctx`. Result lines: `comboLine(chain, chain)` (the scene adds best/new-best in Task 5), plus `noMoreOrders` when exhausted; `chain` set on the result.

- [ ] **Step 4: Run the tests**

Run: `npm test && npx tsc --noEmit`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: combo chain quest"
```

---

### Task 4: Saves and settings

**Files:**
- Modify: `src/game/save.ts`
- Test: `tests/game/save.test.ts`

**Interfaces:**
- Produces: `Settings = { view: 'map' | 'follow'; quest: QuestChoice }`, `QuestChoice = QuestKind | 'surprise'`; `loadSettings` default `{ view: 'map', quest: 'classic' }`; `resolveQuest(choice: QuestChoice, rng: Rng): QuestKind` (surprise → uniform over `classic|batch|combo`); `SaveData.bestChain?: Record<string, number>`; `recordChain(s: SaveData, cityId: string, chain: number): { save: SaveData; best: number; isNewBest: boolean }`.

- [ ] **Step 1: Write the failing tests**

```ts
it('settings without quest load with quest classic and keep the view', () => {
  st.setItem(SETTINGS_KEY, '{"view":"follow"}'); expect(loadSettings(st)).toEqual({ view: 'follow', quest: 'classic' });
});
it('an unknown quest value falls back to classic but keeps the view', () => {});
it('writing the quest choice keeps the view (and vice versa)', () => {});
it('resolveQuest: surprise picks each of classic/batch/combo across seeds; others pass through', () => {});
it('recordChain: first chain is a new best; lower is not; per city', () => {});
it('a save with bad bestChain values falls back to default; older saves without it load', () => {});
```

- [ ] **Step 2: Run to see them fail**

Run: `npx vitest run tests/game/save.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** (validation in the existing `isSave` / `loadSettings` style).

- [ ] **Step 4: Run** `npm test && npx tsc --noEmit`. Expected: all pass.

- [ ] **Step 5: Commit** `git commit -am "feat: quest choice setting and best chain save"`

---

### Task 5: Run screen: several targets, quest HUD, results

**Files:**
- Modify: `src/scenes/RunScene.ts`, `src/ui/hud.ts`, `src/scenes/ResultScene.ts`, `src/strings.ts`
- Test: `tests/game/run.test.ts` (only if a pure helper is added); manual check in Task 7

**Interfaces:**
- Consumes: `goalArrows`, `activeStops`, `QUESTS[kind].hud/result`, `loadSettings`, `resolveQuest`, `recordChain`, `applyRun`.
- Produces: `ResultData` gains `lines: string[]` and `canChangeQuest: true`; `HudScene.render(state, scooterScreen, arrows: { angle; distM; role; num }[], street)` where angles already include the camera rotation; HUD shows `hud().task` and, when present, `hud().badge` beside the timer.

- [ ] **Step 1:** RunScene resolves the quest each run: `resolveQuest(loadSettings(storage).quest, rng)`; Next run re-resolves (Surprise varies per run).
- [ ] **Step 2:** Map markers for every active stop (pickup green, dropoff pink, number drawn inside when `num > 0`); HUD draws up to 4 orbiting arrows (`angle + camRot`), each with distance, and the number for batch.
- [ ] **Step 3:** `finish()`: `result = QUESTS[kind].result(q, mood)`; for combo `recordChain` and add `comboLine(chain, best)` and `newBest` when beaten; `applyRun(save, cityId, result.coins, fogKeys, explored)`; results title = Delivered!/Too late! for Classic/Batch, `Chain over` for Combo; show `result.lines` and `q.note`; fact card from `factPoiId`.
- [ ] **Step 4:** ResultScene: lines under the stars; a `Change quest` link beside `Menu` that opens the quest picker for the current city (Task 6 scene key `quest`, data `{ target: 'current' }`).
- [ ] **Step 5:** Run `npm test && npx tsc --noEmit && npm run build`. Expected: all pass, build succeeds.
- [ ] **Step 6:** Commit `git commit -am "feat: multi-target HUD, quest results"`

---

### Task 6: Quest picker

**Files:**
- Create: `src/scenes/QuestScene.ts`
- Modify: `src/main.ts`, `src/scenes/MenuScene.ts`, `src/scenes/PlaceScene.ts`, `src/strings.ts`

**Interfaces:**
- Consumes: `loadSettings`/`writeSettings`, `SaveData.bestChain`, `beginCity`, BootScene (`{ cityId }`), PlaceScene (`{ place }`).
- Produces: scene key `quest`, data `{ target: { cityId: string } | { place: SavedPlace } | 'current' }`. Cards: Classic, Batch run, Combo chain (shows `best chain N` for that city when present), Surprise me — title + one-line blurb (copy from spec §4.3–4.4 cards; Classic: "One pickup, one drop. The original."; Surprise: "A different quest each run."). Picking writes `settings.quest`, then: city → `boot` with `{ cityId }`; place → `place` with `{ place }` (download then run); `'current'` → `run`. Enter = remembered choice; Back → menu.
- Flow changes: Menu city cards and the Anywhere/recent-place path go through `quest` first; **Continue** skips the picker (uses the remembered choice).

- [ ] **Step 1:** Implement the scene (Phaser text/rectangles like MenuScene; relayout on resize; tap-friendly 66 px cards).
- [ ] **Step 2:** Wire Menu → quest → boot/place; PlaceScene's search results and recent places → quest (place) → download; Continue unchanged.
- [ ] **Step 3:** Run `npm test && npx tsc --noEmit && npm run build`. Expected: pass.
- [ ] **Step 4:** Commit `git commit -am "feat: quest picker"`

---

### Task 7: Every city × every quest, and a browser pass

**Files:**
- Modify: `tests/game/hanoi.smoke.test.ts`

- [ ] **Step 1: Smoke test**

```ts
for (const city of CITIES) for (const kind of ['classic', 'batch', 'combo'] as const)
  it(`${city.name} ${kind}: starts on a road, every stop target is drivable, 15 seeds`, () => {
    // startRun(env, fog, seed, kind); surfaceAt(vehicle.pos) === 'road'; every stop.target is 'road'
  }, 60_000);
it('combo: 10 forced deliveries in each city never throw', () => { /* teleport to the active stop and step */ });
```
Run: `npm test`. Expected: all pass, suite still well under 10 s.

- [ ] **Step 2: Browser check** (`npm run dev`, Playwright): Menu → Hanoi → picker → Batch: checklist and 3 numbered arrows; deliver out of order; results "3/3 delivered". Combo: ×N badge rises; let a timer run out → "Chain over", best chain saved, picker card shows it. Surprise: two Next runs can differ. Follow view (V): arrows still point at their stops. Phone size 390×844: picker cards and HUD fit. Continue skips the picker. An Anywhere place → picker → run.
- [ ] **Step 3: Commit** `git commit -am "test: all quests in all cities"`
