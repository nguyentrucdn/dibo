# Dibo — Design

*Date: 2026-12-17 · Status: approved*

## 1. Intent

A casual, couch-played **delivery game set in real places built from OpenStreetMap (OSM)**.
The player races short delivery runs through real streets while funny, crazy (always SFW)
things get in the way.

- **Primary why:** a pure time-killer. Short, replayable, "one more run".
- **Bonus why:** curiosity about real places. Players who care pick up small facts about
  notable spots; players who don't are never slowed down by it.

## 2. Goals, non-goals, anti-goals

**Goals**
- A run takes 1–3 minutes and is fun on its own.
- The real map matters: streets shape routes, and map features decide where chaos happens.
- Exploration persists: fog clears across runs, districts unlock.
- Plays in a phone or desktop browser; sharing = a link.

**Non-goals (for now)**
- Real-world GPS / walking play.
- Accounts, multiplayer, leaderboards, monetization.
- 3D graphics (kept possible later, see §5).
- Turn-by-turn realistic traffic simulation.

**Anti-goals (failure even if it "works")**
- Feels like a navigation app or a quiz instead of a game.
- Learning content interrupts play (forced popups, reading required).
- Anything non-SFW, gory, or mean-spirited; real crashes or injury.
- Runs that are long, slow, or lost to unreadable map clutter.

## 3. Core experience

### 3.1 The run (core loop)
1. Pick a city → district → start a run.
2. An order appears: pick up at a real shop (OSM POI), deliver to a real address/POI.
3. Drive a scooter top-down through real streets; a soft arrow points toward the goal
   (no full route line — finding the route is the game).
4. 1–3 chaos events trigger during the run.
5. Deliver before the timer ends → score (time left, package condition, style bonuses)
   → 0–3 stars, coins.
6. If the drop-off is a notable place, an optional **fact card** appears (tap to read, or ignore).

### 3.2 Progression
- **Fog of war:** each street segment driven is revealed and saved per city.
- **District unlock:** reveal X% of a district or earn N stars to unlock the next.
- **Chaos escalation:** early runs use mostly street chaos; absurd chaos weight grows with
  player level.
- **Cosmetics (coins):** scooter colors, helmets, box styles. No gameplay power.

### 3.3 Chaos events
Two layers, picked randomly per run, placed using map data where possible.

| Layer | Example | Map hook | Effect |
|---|---|---|---|
| Street | Rush-hour wave | major roads / intersections | slow cars block lanes |
| Street | Duck family crossing | near water / parks | wait or detour; honking costs points |
| Street | Sudden rain | anywhere | slippery steering |
| Street | Vendor cart in alley | near markets / shops | narrow lane blocked |
| Street | Wedding / parade | primary roads | road closed, detour |
| Absurd | Giant cat on roundabout | roundabouts | roundabout blocked until booped |
| Absurd | Grumpy package | — | hard turns/bumps drain package mood |
| Absurd | Mole "sinkhole" | anywhere | hole moves around |
| Absurd | Pigeon steals order | anywhere | chase it to get the order back |
| Absurd | Gravity flip | — | controls/view inverted 10 s |

Rules: bumping into things costs time or causes a wobble, never a crash. Cartoony toy-town
art. Event system must make adding new events easy (data + small behavior module).

### 3.4 Places
- **Curated cities (launch: 2–3):** pre-processed OSM extracts, hand-tuned districts,
  hand-placed chaos hotspots and fact cards.
- **"Try any place" (beta):** player searches a place; the game fetches OSM data live,
  builds a playable area automatically, and generates orders/chaos from map features.
  Clearly labeled beta; quality may vary.

## 4. Look and controls
- Top-down (optionally slightly tilted feel via shading), toy-town style: roads as flat
  shapes, buildings as simple blocks with soft shadows, parks/water as colored areas.
- Desktop: arrow keys / WASD, space = honk/boost. Mobile: on-screen joystick + buttons.
- Small persistent "© OpenStreetMap contributors" credit on map screens.

## 5. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **A. 2D web, TypeScript + Phaser** | Fastest to a playable, runs everywhere, flatter look | **Chosen** |
| B. 3D web, three.js | Charming extruded diorama, roughly 2× effort, phone perf risk | Rejected for now |
| C. Native mobile (Godot/Unity) | Best feel, app stores, heavy OSM tooling, slow iteration | Rejected |

Why A: the fun is the loop and chaos, not the graphics. Map data/game logic kept separate
from rendering so a 3D look could come later.

## 6. Technical shape (decided)
- **Stack:** TypeScript, Phaser 3, Vite. Static site, no backend.
- **OSM data source:**
  - Curated: offline pipeline (script) pulls OSM data (Overpass or regional extract),
    cleans it, outputs per-city JSON (roads graph, building polygons, water/parks, POIs)
    committed to the repo.
  - Any place: browser calls the public Overpass API for a bounded area (~1–1.5 km
    square), runs the same cleaning logic client-side, caches result locally.
- **Shared map-processing module** used by both the offline script and the browser.
- **Projection:** lat/lon → local metric coordinates (equirectangular around area center).
- **Persistence:** localStorage (fog, stars, coins, cosmetics, settings). No accounts.

## 7. Decided by me (builder's calls — open to change)
- Run length 1–3 min, 1–3 chaos events per run.
- Scooter drives on road surface; buildings are solid; going off-road is slow (not blocked).
- Goal direction arrow instead of a route line.
- Fog revealed per road segment.
- Chaos placement uses OSM tags (water, leisure=park, amenity=marketplace, junction=roundabout, highway class).
- Fact cards for curated cities are hand-written; for "any place", only the OSM name and
  type are shown (plus Wikipedia summary when an OSM `wikipedia` tag exists — optional, later).
- First milestone: **one curated district, delivery loop, fog, 3 chaos events** (rush-hour,
  ducks, giant cat) — to answer "is this fun?" before scaling.

## 8. Constraints
- OSM data is ODbL: attribution required; derived data files carry the same license.
- Public Overpass API has usage limits; fine at hobby scale, needs a plan (own instance or
  cached tiles) if traffic grows.
- Must run smoothly on mid-range phones in a browser.

## 9. Left to the builder
- Exact physics tuning, scoring formulas, unlock thresholds.
- Art production details and asset pipeline.
- Road-graph simplification method and how to handle messy OSM (dual carriageways,
  footpaths, missing data).
- How "any place" picks the play area boundaries and rejects unplayable areas.

## 10. Launch cities (builder's call, owner delegated)
1. **Hanoi — Old Quarter / Hoàn Kiếm** (first milestone district). Dense, chaotic scooter
   streets, markets, the lake for ducks — the best fit for the game's tone.
2. **Amsterdam — Canal Ring.** Canals everywhere (water chaos, bridges as chokepoints),
   excellent OSM data, very different street shape.
3. **Lisbon — Baixa / Alfama.** Grid downtown next to a tangled old quarter, squares and
   viewpoints for fact cards.

## 11. Language
English UI at launch; keep text in string tables so translations can be added later.
