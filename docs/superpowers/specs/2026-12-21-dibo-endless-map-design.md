# Endless map in Survival — design

## Intent

Survival is "drive and dodge for as long as you can", and the 2.5 km map edge cuts runs short: you end up
circling the same streets or pinned against the wall. The map should keep growing around you, so a long run
can go anywhere. The 2.5 km square is still downloaded up front, as today; more map is fetched on demand
once you head out of it.

## Goals

- In Survival, driving towards the edge of the loaded map fetches the next square of map before you get there.
  The squares are about 500 m and come from the same map server as today.
- The new squares look and behave exactly like the rest of the map: the same drawing, roads that join at the
  seams, buildings you can't drive through, shooters that spawn there, street names.
- If a square isn't ready when you reach it, its edge stays a wall and the HUD says "Loading map…" until it
  arrives. If the server fails, it keeps retrying; the run never ends because of it.
- Squares far behind you stop being drawn, so a long run stays within the phone's GPU budget. Their data is
  kept, and they are drawn again if you come back.

## Non-goals

- Other modes, which keep their fixed map: deliveries and quests (their stops are placed in the preloaded
  map), Breakthrough (its goal is the far edge), Battle and matches with friends (both phones need the same map).
- Saving the extra squares. The next run starts from the 2.5 km preload again. Extra squares don't count
  towards "% explored" and have no fog haze.
- A faster map source (vector tiles); that can replace the fetcher later.

## Anti-goals

- A frame hitch on every square big enough to make dodging unfair: parse and draw work is spread out, at
  most one square's drawing per frame.
- Overloading the public map server: one request at a time, nearest square first, and only squares you are
  heading towards.
- Visible seams: roads that don't meet, buildings cut in half with different roof colours, or a hairline
  gap between tiles.

## Approaches

- **A. Fetch ~500 m squares from the current map server — picked.** It reuses the parser and the tile
  drawer, so new map looks identical. The cost is that the server is slow and unreliable, which is why the
  game prefetches and falls back to the wall with "Loading map…".
- B. Vector tiles from a free tile host. Fast and reliable, but a new data format, decoder and drawing
  path, and the seam with the preloaded map may not line up. Kept as a later swap for the fetcher.
- C. A bigger ring downloaded in the background. Simple, but still has an edge.

## Decided

- **The grid.** The drawn preload (bounds + 60 m margin on each side) is split exactly into N×M cells of
  roughly 500 m (`n = round(width / 500)`, cell width = width / n; the same for height). The grid continues
  past it in every direction. Cells inside the preload are "loaded" from the start, so the preload is never
  fetched twice. The cells are therefore not exactly 500 m, and not exactly square in built-in cities whose
  map isn't square.
- **One coordinate frame.** Squares are projected around the preload map's centre (the same equirectangular
  projection), so everything shares one metric frame. A square's metric rect is turned into the lat/lon box
  for the query with the inverse projection.
- **Query and clip.** The Overpass query is today's query, with the box padded by about 50 m so that roads
  crossing the edge are returned. The results are parsed with today's parser, using the shared centre. Roads
  and areas are then clipped exactly to the cell rect, so both sides of a seam end at the same point:
  - roads join in the road network at the seam;
  - a building split across a seam keeps its OSM id, so both halves get the same roof colour.
- **Ids.** A road id gets a suffix for the cell it came from (`w123@3,-1`), because the same OSM way can
  appear in several cells and road ids are map keys.
- **When to fetch.** Cells within 300 m of the vehicle that aren't loaded are queued. The queue goes nearest
  first, with one request in flight at a time. A failure is retried after a back-off of about 5 s, then
  10 s, then 20 s, then 20 s from then on.
- **Applying a square.** Its roads, areas and POIs are appended to the run's map. They are added to the
  spatial index incrementally, which is already cell-based. Caches that were built from the map are then
  refreshed: road graph, enemy road samples, and any others keyed by the map. The square is drawn at the
  preload's px/m and its street labels are added.
- **The wall.** "On the map" means inside a loaded cell, instead of inside the fixed bounds. This applies to
  driving, and to flying too.
- **The camera.** In north-up view the camera bounds grow to cover the loaded cells. Follow view has no bounds.
- **Drawn-square cap.** Extra squares more than about 1 km from the vehicle have their textures destroyed,
  and they are redrawn on return. Up to 16 extra squares are drawn at a time, roughly 9M px on top of the
  preload's budget, which a phone's GPU can hold; the build will measure this.
- **Loading note.** When the vehicle is pushing against an edge whose cell is queued or in flight, the HUD
  shows "Loading map…". After a failure it shows "Map server busy — retrying…".

## Left to the builder

- Where the chunk logic lives. A suggestion: `src/map/chunks.ts` holds the pure grid, the queue and the
  application to the map and index; a small RunScene hook handles the fetching, drawing and evicting.
- How caches keyed by the map are invalidated: a version counter on the map, or an explicit "map grew"
  call. Either is fine, as long as every per-map cache is covered.
- How draw work is spread over frames.
- Tests:
  - the pure parts: the grid fits the preload exactly, cell ↔ lat/lon boxes, seam clipping joins roads,
    queue order, back-off, and that a run never ends because of a failed fetch;
  - one RunScene-level check in the browser that driving out of the preload in Survival loads and draws a
    square.
