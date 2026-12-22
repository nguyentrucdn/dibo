# Endless Survival Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In Survival, the map keeps growing in ~500 m squares fetched from Overpass as you drive out of the 2.5 km preload, instead of stopping at a wall.

**Architecture:** A pure chunk grid (`src/map/chunks.ts`) extends the preload's drawn rect in every direction. A per-run `World` copy of the map and spatial index (`src/map/world.ts`) grows as squares arrive. A `ChunkLoader` (`src/map/chunkLoader.ts`) queues and fetches squares near the vehicle, one at a time with back-off. `ChunkTiles` (`src/render/chunkTiles.ts`) draws, evicts and redraws square textures. RunScene wires these in for solo Survival only.

**Tech Stack:** TypeScript strict, Phaser 3.90, Vite, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-21-dibo-endless-map-design.md`

## Global Constraints

- Survival only, and never in a match with friends. Every other mode keeps today's fixed map and wall.
- The shared `GameCtx.map` / `GameCtx.index` are never mutated: the next run starts from the 2.5 km preload.
- Extra squares get no fog and do not change "% explored" or the save.
- Grid: `n = max(1, round(drawnWidth / 500))` and cell width = drawnWidth / n, where drawnWidth = bounds.w + 2·MAP_MARGIN_M. The same for height. Cell (0,0) starts at the drawn preload's top-left corner, so the preload is exactly cells 0..n-1 × 0..m-1.
- The query box is padded by 50 m. Roads and areas are clipped exactly to the cell rect. Road ids get the suffix `@cx,cy`. Area ids keep the OSM id.
- Fetch cells within 300 m of the vehicle, nearest first, one request in flight. Retry back-off: 5 s, 10 s, 20 s, then 20 s.
- Extra squares farther than 1000 m from the vehicle are evicted. At most 16 extra squares are drawn. At most one square is drawn per frame.
- HUD copy: "Loading map…" while waiting at an unloaded edge; "Map server busy — retrying…" after a failure for that cell.
- Commits: repo-local author, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Work on branch `endless-map`.

## Review Focus

- Mapping a world point to a cell for negative coordinates and on exact cell edges (`Math.floor`, not truncation). Covered by a Task 1 test.
- A road crossing a seam must join the road graph exactly where the preload ends (preload roads are clipped at +60 m, which is the grid edge). Covered by a Task 2 test.
- A run that ends while a fetch is in flight must not apply the late result to the next run's world. Covered by a Task 3 test (`dispose()`).
- Shooters and spawn spots after a square loads: the per-map caches must be dropped, or spawns never reach new streets. Covered by a Task 2 test.
- Built-in cities whose bounds are not square, giving non-square cells. Covered by a Task 1 test.

---

### Task 1: Chunk grid and chunk parsing

**Files:**
- Create: `src/map/chunks.ts`
- Modify: `src/map/project.ts` (add `toLatLon`); `src/map/parseOverpass.ts` (export `Rect`, add `opts`)
- Test: `tests/map/chunks.test.ts`

**Interfaces:**
- Produces:
  - `type Rect = { x0: number; y0: number; x1: number; y1: number }`, exported from parseOverpass.ts.
  - `makeProjection(c).toLatLon(x: number, y: number): LatLon`.
  - `parseOverpass(json, bbox, opts?: { center?: LatLon; clip?: Rect; idSuffix?: string }): MapData`. With `clip`:
    - roads (`clipRoads`) and areas (`clipRing`) are cut exactly to `clip`;
    - POIs outside `clip` are dropped;
    - every road id gets `idSuffix`, pieces included (`w1.1@2,0`).
    - With `center`, it projects around `center` instead of the bbox centre.
  - In `src/map/chunks.ts`:
    - `CHUNK_TARGET_M = 500`, `PREFETCH_M = 300`, `KEEP_DRAWN_M = 1000`, `MAX_DRAWN = 16`, `QUERY_PAD_M = 50`.
    - `type ChunkGrid = { x0: number; y0: number; cw: number; ch: number; nx: number; ny: number }`, where nx/ny = the preload cell counts.
    - `chunkGrid(map: MapData): ChunkGrid`.
    - `cellKey(cx: number, cy: number): string` returns `"cx,cy"`.
    - `cellOf(g, p: Vec2): { cx: number; cy: number }`.
    - `cellRect(g, cx, cy): Rect`.
    - `preloadKeys(g): string[]`.
    - `cellsNear(g, p: Vec2, r: number): { key: string; cx: number; cy: number; d: number }[]`: every cell whose rect is within `r` of `p`, with `d` = distance from `p` to the rect (0 inside), sorted by `d`.
    - `cellBBox(map: MapData, rect: Rect, padM = QUERY_PAD_M): BBox`.
    - `type ChunkPart = Pick<MapData, 'roads' | 'areas' | 'pois'>`.
    - `parseChunk(json: unknown, map: MapData, cx: number, cy: number, g: ChunkGrid): ChunkPart`.

- [ ] **Step 1: Write the failing tests** in `tests/map/chunks.test.ts`:
  - `grid fits the drawn preload exactly`: for `loadFixtureMap()`, `cellRect(g,0,0).x0 === -(bounds.w/2 + 60)` and `cellRect(g, g.nx-1, g.ny-1).x1 ≈ bounds.w/2 + 60` (toBeCloseTo, 6). Also `preloadKeys(g).length === g.nx * g.ny`.
  - `cells are about 500 m, and follow a non-square map`: for a fake `MapData` with bounds `{w: 2500, h: 1800}`:
    - `g.nx === 5` and `g.ny === 4`;
    - `g.cw` toBeCloseTo 524;
    - `g.ch` toBeCloseTo 480.
  - `cellOf floors negative coordinates and edges`: a point 1 m left of `g.x0` gives cx −1; `g.x0` exactly gives cx 0; `g.x0 + g.cw` gives cx 1.
  - `cellsNear lists the cells ahead, nearest first`: a point 100 m outside the right preload edge returns that cell first with `d = 0`, and includes no cell with `d > 300`.
  - `toLatLon inverts toLocal`: round trip within 1e-9 degrees, at 3 points.
  - `cellBBox pads by 50 m`: projecting the bbox corners back gives the rect ±50 m (toBeCloseTo, 3).
  - `parseChunk clips to the cell and tags road ids`: take the fixture JSON and a grid built from `{...fixtureMap}`. Use a cell that a fixture road crosses. Every road point lies inside `cellRect` (±1e-9). Every id ends with `@cx,cy`. A road crossing the shared edge of two neighbouring cells ends at the same point in both (toBeCloseTo, 6).

- [ ] **Step 2: Run them**

  Run: `npx vitest run tests/map/chunks.test.ts`.
  Expected: FAIL, module not found.

- [ ] **Step 3: Implement** `toLatLon`, the `parseOverpass` opts (the existing behaviour is unchanged without opts) and `src/map/chunks.ts`. `parseChunk` calls `parseOverpass(json, cellBBox(map, rect), { center: map.center, clip: rect, idSuffix: '@' + cellKey(cx, cy) })` and returns its roads, areas and pois.

- [ ] **Step 4: Run** `npx vitest run tests/map`.

  Expected: all PASS, including the existing parseOverpass tests.

- [ ] **Step 5: Commit**: `Chunk grid and per-square parsing for the endless map`.

### Task 2: World that grows, and wall at the loaded edge

**Files:**
- Create: `src/map/world.ts`; `src/map/mapCaches.ts`
- Modify:
  - `src/map/spatial.ts`: export `indexRoad(idx, road)` and `indexArea(idx, area)` used by `createSpatialIndex`; add `extent?: (p: Vec2) => boolean` to `SpatialIndex`; add `insideWorld`.
  - `src/game/vehicle.ts:80-82`: use `insideWorld(index, q)` instead of `onMap(index.map, q)`.
  - Every per-map WeakMap cache: `src/game/quests/roadGraph.ts` (`graphs`), `src/game/enemies.ts` (`samples`), `src/game/quests/common.ts` (`targetCache`), `src/game/quests/race.ts` (`courses`), `src/game/chaos/ducks.ts` (`spotCache`). Each is created with `mapCache()`.
- Test: `tests/map/world.test.ts`

**Interfaces:**
- Consumes: Task 1's `chunkGrid`, `preloadKeys`, `cellOf`, `cellKey`, `ChunkGrid`, `ChunkPart`.
- Produces:
  - `mapCache<K extends object, V>(): WeakMap<K, V>`: registers the map, and `forgetCaches(key: object): void` deletes `key` from every registered cache.
  - `insideWorld(index: SpatialIndex, p: Vec2): boolean`, which is `index.extent ? index.extent(p) : onMap(index.map, p)`.
  - `type World = { map: MapData; index: SpatialIndex; grid: ChunkGrid; loaded: Set<string> }`.
  - `createWorld(base: MapData): World`:
    - a new MapData with copied `roads/areas/pois` arrays, and a fresh index;
    - `loaded` = preloadKeys;
    - `index.extent = p => loaded.has(key of cellOf(p))`.
  - `addChunk(world: World, key: string, part: ChunkPart): void`:
    - appends to map arrays, indexes the new roads and areas, adds them to `index.roads`;
    - marks `key` loaded;
    - calls `forgetCaches(world.map)` and `forgetCaches(world.index)`.

- [ ] **Step 1: Write the failing tests** in `tests/map/world.test.ts`. Build a world from a small synthetic preload map (bounds 1000×1000, one road along y=100 from x=−560 to x=560, i.e. up to the +60 drawn edge; the grid is then 2×2 cells of 560 m). The chunk part for cell (2,1) is one road from (560,100) to (900,100), with id `wX@2,1`.
  - `createWorld does not touch the base map`: after `addChunk`, `base.roads.length` is unchanged.
  - `the wall is the loaded edge`: `insideWorld(w.index, {x: 700, y: 100})` is false before `addChunk` and true after. A point in a never-loaded cell stays false.
  - `a road crossing the seam joins the road graph`: after `addChunk`, `roadGraph(w.map)` has a path from the node at (−560,100) to the node at (900,100). Check with `flowField(g, nearestNode(g, {x:900,y:100}))[nearestNode(g,{x:-560,y:100})]` being finite.
  - `shooters can spawn on new streets`: call `roadsideSpot(w.map, createRng(1), {x:0,y:0}, 0, 300)` first, to fill its cache. After `addChunk`, `roadsideSpot(w.map, createRng(1), {x: 800, y: 100}, 0, 60)` is not null.
  - `driving stops at the loaded edge and continues once loaded`: `stepVehicle` east along the road for 30 s with `insideWorld` before loading never passes x 561. After `addChunk`, the same drive passes x 600.

- [ ] **Step 2: Run** `npx vitest run tests/map/world.test.ts`.

  Expected: FAIL, module not found.

- [ ] **Step 3: Implement** `mapCaches.ts`, the spatial exports, `world.ts`, the vehicle change, and switch each listed cache to `mapCache()`.

- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit`.

  Expected: all PASS. The existing vehicle map-edge tests still pass, because an index with no `extent` falls back to `onMap`.

- [ ] **Step 5: Commit**: `World map that grows by squares; wall at the loaded edge`.

### Task 3: Chunk loader (queue, fetch, back-off, status)

**Files:**
- Create: `src/map/chunkLoader.ts`
- Test: `tests/map/chunkLoader.test.ts`

**Interfaces:**
- Consumes: Task 1's `cellsNear`, `cellRect`, `cellBBox`, `parseChunk`, `PREFETCH_M`; Task 2's `World`, `addChunk`.
- Produces:
  - `type FetchChunk = (bbox: BBox) => Promise<unknown>`.
  - `type EdgeStatus = 'loading' | 'retrying' | null`.
  - `BACKOFF_SEC = [5, 10, 20]` (the last repeats).
  - `class ChunkLoader`:
    - `constructor(world: World, fetchChunk: FetchChunk, now: () => number /* seconds */)`
    - `update(pos: Vec2): void`: queues unloaded cells within PREFETCH_M. Starts the nearest one that is due, if none is in flight.
    - `takeApplied(): { key: string; rect: Rect; part: ChunkPart }[]`: squares added to the world since the last call.
    - `edgeStatus(pos: Vec2, heading: number): EdgeStatus`: looks at the point 15 m ahead. If it is outside the world, returns `'retrying'` when that cell has failed at least once, otherwise `'loading'`. Otherwise returns `null`.
    - `dispose(): void`: results arriving after this are ignored.
  - In RunScene, `fetchChunk` is `b => fetchOverpass(b, { maxAttempts: 1 })`.

- [ ] **Step 1: Write the failing tests** in `tests/map/chunkLoader.test.ts`. Use the Task 2 synthetic world, a fake clock, and a fake `fetchChunk` that records bboxes and returns controllable promises. Each fake response is Overpass JSON with one way. Build it from the world's projection with `toLatLon`.
  - `fetches nothing deep inside the preload`: `update({x:0,y:0})` does not call fetch.
  - `near the edge, fetches the nearest cell first, one at a time`: `update` at 50 m from the right edge makes one call, and its bbox is that cell's padded box. A second `update` before it resolves makes no new call.
  - `applies a square and reports it once`: after resolving, `takeApplied()` returns that key once, and the next call returns `[]`. `world.loaded` has the key.
  - `backs off 5, 10, 20, 20 s after failures`: reject repeatedly. A re-fetch only happens once `now` has advanced by 5, then 10, then 20, then 20 s, not earlier.
  - `a failing server never throws out of update`: rejections with `new Error('Overpass unavailable')` leave `update` returning normally.
  - `edge status`: `'loading'` facing an unloaded queued cell, `'retrying'` after one failure, `null` facing the inside.
  - `late result after dispose is ignored`: dispose, then resolve. `world.loaded` doesn't gain the key, and `takeApplied()` is empty.

- [ ] **Step 2: Run** `npx vitest run tests/map/chunkLoader.test.ts`.

  Expected: FAIL, module not found.

- [ ] **Step 3: Implement** `ChunkLoader`. Parsing happens in the promise's `then`: `parseChunk`, then `addChunk`, then push onto the applied list.

- [ ] **Step 4: Run** `npx vitest run tests/map`.

  Expected: all PASS.

- [ ] **Step 5: Commit**: `Chunk loader: prefetch near the edge, one at a time, with back-off`.

### Task 4: Drawing squares, evicting far ones

**Files:**
- Modify: `src/render/drawMap.ts`
  - export `mapPxPerM(map: MapData): number`, which is `pxPerMFor` of the drawn preload area;
  - export `drawTileImage(scene, key: string, rect: Rect, areas: Area[], roads: Road[], PX: number): Phaser.GameObjects.Image`, extracted from the `buildMapTiles` loop (it computes the park trees itself);
  - `buildMapTiles` uses `drawTileImage`.
- Modify: `src/map/chunks.ts`: add the pure `drawPlan`.
- Create: `src/render/chunkTiles.ts`
- Test: `tests/map/chunks.test.ts` (drawPlan)

**Interfaces:**
- Consumes: Task 1's `KEEP_DRAWN_M`, `MAX_DRAWN`, `Rect`, `ChunkPart`; `addStreetLabels` (pass `{ ...map, roads: part.roads }`).
- Produces:
  - `drawPlan(squares: { key: string; rect: Rect }[], drawn: ReadonlySet<string>, pos: Vec2): { draw: string | null; drop: string[] }`:
    - drops drawn squares farther than KEEP_DRAWN_M (rect distance);
    - if more than MAX_DRAWN would remain, also drops the farthest;
    - `draw` = the nearest undrawn square within KEEP_DRAWN_M, if the cap allows; else `null`.
  - `class ChunkTiles`:
    - `constructor(scene: Phaser.Scene, PX: number)`
    - `add(key: string, rect: Rect, part: ChunkPart): void`
    - `step(pos: Vec2): StreetLabel[]`: applies `drawPlan` (destroying the dropped textures, images and labels; drawing one square) and returns the labels added this frame.
    - `destroy(): void`
  - The texture key prefix is `chunktile-`. `buildMapTiles` also removes stale `chunktile-` textures at the start of a run.

- [ ] **Step 1: Write the failing tests** for `drawPlan`:
  - it draws the nearest undrawn square within 1000 m;
  - it drops a drawn square 1200 m away;
  - with 16 drawn plus 1 nearer undrawn, it drops the farthest and draws the near one;
  - it draws at most one square per call.

- [ ] **Step 2: Run** `npx vitest run tests/map/chunks.test.ts`.

  Expected: the new tests FAIL.

- [ ] **Step 3: Implement** `drawPlan`, the drawMap extraction and `ChunkTiles`.

- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit`.

  Expected: all PASS.

- [ ] **Step 5: Commit**: `Draw map squares on demand and evict far ones`.

### Task 5: Wire into Survival

**Files:**
- Modify:
  - `src/scenes/RunScene.ts`: in `create()`, after `kind` is resolved and before `startRun`, for solo `survival` only:
    1. `world = createWorld(ctx.map)`;
    2. `this.env.map = world.map; this.env.index = world.index`;
    3. create the loader and `ChunkTiles`.
    - In `update()`:
      - `loader.update(v.pos)`;
      - `takeApplied()` goes to `tiles.add`;
      - `this.labels.push(...tiles.step(v.pos))`;
      - `hud.setNotice(...)` from `edgeStatus`;
      - in map view, grow the camera bounds to cover the loaded cells when a square is applied.
    - `streetNameAt` uses `this.env.index`.
    - On finish and shutdown: `loader.dispose(); tiles.destroy()`, and the notice is cleared.
  - `src/ui/hud.ts`: `setNotice(text: string | null)`, a centred chip under the top bar, hidden when null.
  - `src/strings.ts`: `mapLoading: 'Loading map…'`, `mapRetrying: 'Map server busy — retrying…'`.
- Test: `tests/scenes/` (none needed beyond Tasks 1–4); browser check below.

**Interfaces:**
- Consumes: all of the above.

- [ ] **Step 1: Run** `npx vitest run && npx tsc --noEmit && npm run build`.

  Expected: all PASS.

- [ ] **Step 2: Browser check.** Start `npm run dev` in the background (ask first: it was stopped for low memory). Use Playwright and `window.__dibo`:
  1. Start Survival in a built-in city.
  2. Teleport the vehicle to 40 m inside the right edge and drive east.
  3. Expected:
     - "Loading map…" shows;
     - a `chunktile-` texture appears within about 20 s;
     - the vehicle passes the old edge;
     - a screenshot shows the roads joining at the seam.
  4. Go back to the menu and start Deliveries in the same city. Expected: the wall is at the preload edge.

- [ ] **Step 3: Commit**: `Survival: endless map that loads as you drive`.
