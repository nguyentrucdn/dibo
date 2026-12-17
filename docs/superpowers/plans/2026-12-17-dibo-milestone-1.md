# Dibo Milestone 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable browser prototype: delivery runs through Hanoi's Old Quarter built from OSM, with persistent fog and three chaos events (rush hour, ducks, giant cat) — enough to answer "is this fun?".

**Architecture:** Pure, unit-tested game logic (`src/map`, `src/game`) with no Phaser imports; thin Phaser scenes (`src/scenes`) render and feed input. City data is pre-baked by a Node script from Overpass into `public/cities/*.json`; the same parser module (`src/map/parseOverpass.ts`) will later run in the browser for "any place".

**Tech Stack:** TypeScript (strict), Phaser 3, Vite, Vitest, tsx (for scripts).

**Spec:** `docs/superpowers/specs/2026-12-17-dibo-design.md`

## Global Constraints

- Static site only, no backend. `npm run build` must produce a deployable `dist/`.
- Game logic in `src/map` and `src/game` must not import Phaser (keeps it testable and renderer-swappable for a later 3D look).
- Map screens show a persistent "© OpenStreetMap contributors" credit.
- English UI; all player-facing strings live in `src/strings.ts`.
- SFW, cartoony: collisions cost time or cause a wobble, never a crash/injury.
- Run length 1–3 minutes: order time limit clamped to 60–180 s.
- 1–3 chaos events per run.
- Persistence via localStorage only; no accounts.
- First district: Hanoi Old Quarter / Hoàn Kiếm, bbox `south=21.0255, west=105.8460, north=21.0390, east=105.8570`.

## Review Focus

1. Messy OSM input (ways referencing missing nodes, unnamed POIs, multipolygon relations like Hoàn Kiếm lake) → parser skips or handles them without throwing. *Test in Task 2.*
2. Corrupt, missing, or older-version save in localStorage → game starts with a fresh save, never crashes. *Test in Task 6.*
3. Order generation with POIs too close, identical, or fewer than 2 POIs → distinct pickup/dropoff at ≥ 300 m apart, or a clear error. *Test in Task 4.*
4. A chaos event with no valid spawn place in the map (e.g. no roundabout) → event is skipped and another is chosen; run still gets ≥ 1 event. *Test in Task 7.*
5. Huge frame gaps (tab hidden, slow phone) → `dt` clamped so the scooter never tunnels through buildings. *Test in Task 5.*

---

### Task 1: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts`, `src/strings.ts`, `src/game/rng.ts`, `.gitignore`
- Test: `tests/game/rng.test.ts`

**Interfaces:**
- Produces: `createRng(seed: number): () => number` (mulberry32, returns [0,1)); `pick<T>(rng, items: T[]): T`; `STRINGS` object.

- [ ] **Step 1:** `git init`; create `package.json` with scripts `dev` (vite), `build` (tsc --noEmit && vite build), `test` (vitest run), `build-city` (tsx scripts/build-city.ts). Deps: `phaser@^3`; devDeps: `typescript`, `vite`, `vitest`, `tsx`, `@types/node`.
- [ ] **Step 2:** Write failing test: `createRng(42)` called twice yields identical sequences; 1000 values all in `[0,1)`; `pick(rng, [])` throws.
- [ ] **Step 3:** Run `npm test` → FAIL (module missing).
- [ ] **Step 4:** Implement `src/game/rng.ts`. `src/main.ts` boots an empty Phaser game (800×600, `Scale.RESIZE`) so `npm run dev` shows a blank canvas. `src/strings.ts` exports `STRINGS = { osmCredit: "© OpenStreetMap contributors", ... }`.
- [ ] **Step 5:** `npm test` → PASS; `npm run build` → succeeds.
- [ ] **Step 6:** Commit `chore: scaffold vite + phaser + vitest`.

### Task 2: Map types, projection, Overpass parser

**Files:**
- Create: `src/map/types.ts`, `src/map/project.ts`, `src/map/parseOverpass.ts`
- Test: `tests/map/project.test.ts`, `tests/map/parseOverpass.test.ts`, fixture `tests/fixtures/overpass-small.json` (hand-written, ~10 elements)

**Interfaces:**
- Produces:
  ```ts
  type Vec2 = { x: number; y: number };            // metres, +x east, +y south (screen)
  type RoadClass = 'major' | 'minor' | 'alley';
  type Road = { id: string; cls: RoadClass; pts: Vec2[]; widthM: number; roundabout: boolean };
  type Area = { id: string; kind: 'building' | 'water' | 'park'; ring: Vec2[] };
  type PoiKind = 'shop' | 'food' | 'market' | 'landmark' | 'other';
  type Poi = { id: string; name: string; kind: PoiKind; pos: Vec2; tags: Record<string,string> };
  type MapData = { center: {lat:number; lon:number}; bounds: {w:number; h:number}; roads: Road[]; areas: Area[]; pois: Poi[] };
  makeProjection(center: {lat:number; lon:number}): { toLocal(lat:number, lon:number): Vec2 }
  parseOverpass(json: unknown, bbox: {south:number; west:number; north:number; east:number}): MapData
  ```
- Road class mapping: `primary|secondary|trunk` → major (width 10 m); `tertiary|residential|unclassified|living_street` → minor (7 m); `service|pedestrian|alley` → alley (4 m). Skip `footway|steps|path|cycleway|motorway*`.
- POI kind: `shop=*` → shop; `amenity=restaurant|cafe|fast_food` → food; `amenity=marketplace` → market; `tourism=attraction|museum`, `historic=*`, `amenity=place_of_worship` → landmark. Unnamed POIs dropped. Ids prefixed with OSM type: `n123`, `w456`.

- [ ] **Step 1:** Failing tests: projection — center maps to `{0,0}`; 0.001° lat north ≈ `y = -111.3 m` (±0.5); 0.001° lon east at lat 21° ≈ `x = 103.9 m` (±0.5).
- [ ] **Step 2:** Failing tests on fixture: produces expected counts of roads/buildings/water/pois; a way whose node is missing is dropped without throwing; unnamed shop dropped; a `type=multipolygon` relation with `natural=water` yields one water `Area` from its outer ways joined; `junction=roundabout` sets `roundabout: true`; footway excluded.
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4:** Implement. Projection is equirectangular: `x = (lon-lon0)·111320·cos(lat0)`, `y = -(lat-lat0)·110540`. For multipolygon outers, join ways end-to-start into a ring; if they don't close, skip the relation.
- [ ] **Step 5:** Run → PASS. Commit `feat(map): OSM parsing and projection`.

### Task 3: City build script + spatial queries

**Files:**
- Create: `scripts/build-city.ts`, `src/map/cities.ts`, `src/map/spatial.ts`, `public/cities/hanoi-old-quarter.json` (generated, committed), `public/cities/hanoi-old-quarter.facts.json` (hand-written)
- Test: `tests/map/spatial.test.ts`

**Interfaces:**
- Consumes: `parseOverpass`, `MapData`.
- Produces:
  ```ts
  CITIES: { id: string; name: string; bbox: {...}; dataUrl: string; factsUrl: string }[]   // one entry: 'hanoi-old-quarter'
  type Surface = 'road' | 'offroad' | 'building' | 'water';
  createSpatialIndex(map: MapData, cellM = 20): SpatialIndex
  surfaceAt(index: SpatialIndex, p: Vec2): Surface
  nearestRoadPoint(index: SpatialIndex, p: Vec2): { p: Vec2; roadId: string; dist: number }
  ```
- Facts file: `Record<poiId, { title: string; fact: string }>`, at least 5 entries for real landmarks in the bbox (Hoàn Kiếm Lake, Ngọc Sơn Temple, Đồng Xuân Market, St. Joseph's Cathedral, Ô Quan Chưởng gate), ids taken from the generated JSON.

- [ ] **Step 1:** Failing spatial tests on a tiny handmade `MapData` (one straight road width 8, one square building, one water square): point on road centerline → `'road'`; 3.9 m off centerline → road, 4.1 m → offroad; inside building → `'building'`; inside water → `'water'`; `nearestRoadPoint` projects onto the segment.
- [ ] **Step 2:** Run → FAIL. Implement uniform grid index of road segments and area rings; point-in-polygon by ray casting. Precedence: building > water > road > offroad.
- [ ] **Step 3:** Run → PASS.
- [ ] **Step 4:** Implement `scripts/build-city.ts <cityId>`: POST Overpass QL to `https://overpass-api.de/api/interpreter` for the city bbox (highway ways, building ways, natural=water/leisure=park ways+relations, named POI nodes), with a generic `User-Agent: dibo-city-builder`, run `parseOverpass`, write JSON. Run `npm run build-city hanoi-old-quarter`; expect file with > 200 roads, > 1000 buildings, > 50 POIs (print counts).
- [ ] **Step 5:** Write facts file. Commit `feat(map): spatial index and Hanoi city data`.

### Task 4: Orders and scoring

**Files:**
- Create: `src/game/orders.ts`, `src/game/score.ts`
- Test: `tests/game/orders.test.ts`, `tests/game/score.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type Order = { pickup: Poi; dropoff: Poi; timeLimitSec: number };
  createOrder(map: MapData, rng: () => number): Order
  type RunResult = { delivered: boolean; timeLeftSec: number; timeLimitSec: number; packageMood: number /*0–100*/ };
  scoreRun(r: RunResult): { stars: 0|1|2|3; coins: number }
  ```
- Rules: pickup kind ∈ {shop, food, market}; dropoff any POI; straight-line distance ≥ 300 m (retry up to 50 times, then throw `Error('not enough POIs')`); `timeLimitSec = clamp(round(dist / 6 + 30), 60, 180)`.
- Stars: not delivered → 0; delivered and timeLeft/limit ≥ 0.5 and mood ≥ 70 → 3; ratio ≥ 0.2 → 2; else 1. Coins = `stars * 10 + ceil(timeLeftSec)` (0 if not delivered).

- [ ] **Step 1:** Failing tests: pickup ≠ dropoff and ≥ 300 m apart across 100 seeds; time limit within 60–180; map with 1 POI throws `not enough POIs`; map whose POIs are all within 100 m throws; star thresholds at exact boundaries (0.5/70 → 3, 0.49 → 2, 0.2 → 2, 0.19 → 1); undelivered → `{0,0}`.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(game): orders and scoring`.

### Task 5: Vehicle movement

**Files:**
- Create: `src/game/vehicle.ts`
- Test: `tests/game/vehicle.test.ts`

**Interfaces:**
- Consumes: `surfaceAt`, `SpatialIndex`.
- Produces:
  ```ts
  type Vehicle = { pos: Vec2; heading: number /*rad*/; speed: number /*m/s*/; wobbleSec: number };
  type DriveInput = { throttle: number /*-1..1*/; steer: number /*-1..1*/ };
  type Modifiers = { grip: number /*1 normal, 0.4 rain*/; speedMul: number };
  stepVehicle(v: Vehicle, input: DriveInput, dtSec: number, index: SpatialIndex, mods?: Modifiers): { v: Vehicle; bumped: boolean }
  ```
- Values: max speed 14 m/s on road, ×0.4 offroad; water and building are solid. On hitting solid: stay at previous position, speed ×−0.3, `wobbleSec = 0.6`, `bumped = true`. `dt` clamped to 0.05 s and sub-stepped so one sub-step moves ≤ 1 m.

- [ ] **Step 1:** Failing tests: full throttle on road for 3 s reaches near max speed; offroad caps at 5.6 m/s; driving into building never ends with pos inside building and reports `bumped`; a single call with `dt = 2` (tab hidden) at max speed toward a 2 m-thick wall does not pass through; steering with zero speed does not move.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(game): vehicle movement`.

### Task 6: Fog and save

**Files:**
- Create: `src/game/fog.ts`, `src/game/save.ts`
- Test: `tests/game/fog.test.ts`, `tests/game/save.test.ts`

**Interfaces:**
- Produces:
  ```ts
  createFog(map: MapData, revealed?: string[]): Fog            // tracks road sample points keyed "roadId:i", sampled every 10 m
  revealAround(fog: Fog, p: Vec2, radiusM = 40): number        // returns count newly revealed
  revealedKeys(fog: Fog): string[]
  percentRevealed(fog: Fog): number                            // 0–100
  type SaveData = { version: 1; coins: number; level: number; runs: number; fog: Record<cityId, string[]> };
  loadSave(storage: Storage): SaveData
  writeSave(storage: Storage, s: SaveData): void
  ```
- Key `dibo.save`. Level = `1 + floor(runs/5)` stored for chaos escalation.

- [ ] **Step 1:** Failing tests: new fog is 0%; reveal at a road point reveals nearby samples only; revealing everything → 100; restoring from `revealedKeys` gives same percent; unknown keys ignored. Save: empty storage → default save; invalid JSON → default; `version: 0` object → default; round-trip preserves data.
- [ ] **Step 2:** Run → FAIL. Implement (use an in-memory `Storage` stub in tests). Run → PASS. Commit `feat(game): fog of war and save`.

### Task 7: Chaos events

**Files:**
- Create: `src/game/chaos/types.ts`, `src/game/chaos/select.ts`, `src/game/chaos/rushHour.ts`, `src/game/chaos/ducks.ts`, `src/game/chaos/giantCat.ts`
- Test: `tests/game/chaos.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type Obstacle = { id: string; pos: Vec2; radiusM: number; vel?: Vec2; sprite: 'car' | 'duck' | 'cat' };
  interface ChaosEvent {
    readonly kind: 'rushHour' | 'ducks' | 'giantCat';
    readonly layer: 'street' | 'absurd';
    readonly startAtSec: number;
    active: boolean;
    obstacles: Obstacle[];
    update(dtSec: number, player: Vehicle): { timePenaltySec: number; moodDelta: number };
    onHonk?(player: Vehicle): { timePenaltySec: number };   // ducks: −3 s if within 30 m; cat: boop removes it if within 8 m
  }
  type ChaosDef = { kind: ChaosEvent['kind']; layer: 'street'|'absurd'; findSpawn(map: MapData, rng: () => number): Vec2 | null; create(spawn: Vec2, startAtSec: number, map: MapData, rng: () => number): ChaosEvent };
  CHAOS_DEFS: ChaosDef[]
  pickChaos(map: MapData, rng: () => number, level: number, timeLimitSec: number, defs = CHAOS_DEFS): ChaosEvent[]
  ```
- Spawn hooks: rushHour → a point on a `major` road (4–6 slow cars at 3 m/s along it); ducks → a road point within 50 m of a water/park area (5 ducks crossing at 1 m/s); giantCat → a `roundabout` road, else skipped (cat blocks radius 10 m until booped).
- Selection: count = 1 + (rng < 0.5) + (level ≥ 3 && rng < 0.5), max 3; absurd weight = `min(0.15 + 0.1·(level−1), 0.6)`; no duplicate kinds; defs whose `findSpawn` returns null are skipped; `startAtSec` spread across 10%–70% of the time limit. Contact with an obstacle → `bumped` semantics (−2 s, mood −5).

- [ ] **Step 1:** Failing tests: never returns 0 events on the Hanoi fixture map; never > 3; no duplicate kinds; with a map lacking roundabouts, giantCat never appears and a run still has ≥ 1 event; level 1 over 500 seeds yields absurd share < 25%, level 6 yields > 40%; honking near ducks costs 3 s; booping the cat sets `obstacles` empty.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(game): chaos events`.

### Task 8: Run session (game state machine)

**Files:**
- Create: `src/game/run.ts`
- Test: `tests/game/run.test.ts`

**Interfaces:**
- Consumes: Tasks 3–7.
- Produces:
  ```ts
  type Phase = 'toPickup' | 'toDropoff' | 'delivered' | 'failed';
  type RunState = { phase: Phase; order: Order; vehicle: Vehicle; timeLeftSec: number; packageMood: number; chaos: ChaosEvent[]; fog: Fog };
  startRun(map: MapData, index: SpatialIndex, fog: Fog, seed: number, level: number): RunState
  stepRun(s: RunState, input: DriveInput & { honk: boolean }, dtSec: number, index: SpatialIndex): RunState
  goalArrow(s: RunState): number   // heading radians to current goal
  finishRun(s: RunState): RunResult
  ```
- Vehicle starts at the nearest road point to a random POI ≥ 150 m from pickup, heading toward pickup. Within 15 m of pickup → `toDropoff`; within 15 m of dropoff → `delivered`. Timer (`order.timeLimitSec` + 20 s for the pickup leg) runs the whole run; reaching 0 → `failed`. Bump: −2 s and mood −5 (grumpy package hook for later). `revealAround` called every step.

- [ ] **Step 1:** Failing tests on fixture map (extend `tests/fixtures/overpass-small.json` if needed so it has ≥ 3 POIs ≥ 300 m apart): start vehicle is on a road; teleport vehicle to pickup → phase `toDropoff`; then to dropoff → `delivered`; timer reaching 0 → `failed`; delivered result fed to `scoreRun` gives ≥ 1 star; chaos events activate only after their `startAtSec`.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(game): run session`.

### Task 9: Phaser scenes, controls, fact card

**Files:**
- Create: `src/scenes/BootScene.ts`, `src/scenes/RunScene.ts`, `src/scenes/ResultScene.ts`, `src/render/drawMap.ts`, `src/render/fogLayer.ts`, `src/input/controls.ts`, `src/ui/hud.ts`, `src/ui/factCard.ts`
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: everything above; `CITIES`, facts file.
- Produces: `readControls(scene): DriveInput & { honk: boolean }` (arrows/WASD + Space; on touch, left-half virtual joystick + honk button).

- [ ] **Step 1:** BootScene loads city JSON + facts, builds index, loads save → RunScene. Placeholder art: shapes only (roads grey, buildings beige blocks with 3 px darker offset shadow, water blue, parks green, scooter orange triangle, emoji-free simple sprites drawn with Graphics).
- [ ] **Step 2:** RunScene: camera follows scooter at 3 px/m zoom; HUD shows timer, phase text ("Pick up at {name}" / "Deliver to {name}"), goal arrow, package mood, `STRINGS.osmCredit` bottom-right; fog layer darkens unrevealed road areas; obstacles drawn as circles with labels. Calls `stepRun` each frame, writes save on finish.
- [ ] **Step 3:** ResultScene: stars, coins, "% of Old Quarter explored", fact card if dropoff id in facts (dismissable, not blocking "Next run" button).
- [ ] **Step 4:** Verify: `npm test` all PASS; `npm run build` succeeds; `npm run dev`, then in browser: complete a run with keyboard, see result + coins, reload page → fog and coins persist; resize to phone width → joystick works via touch emulation; OSM credit visible.
- [ ] **Step 5:** Commit `feat: playable milestone 1`.
