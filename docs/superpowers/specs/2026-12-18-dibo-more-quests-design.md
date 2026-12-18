# Dibo — More quests: Taxi!, Runaway pup, Street race — Design

Status: approved by the owner in conversation (2026-12-18). Builds on
`2026-12-18-dibo-quests-design.md` (the quest system) and the shipped Monster mayhem quest.

## 1. Intent
Dibo is a casual "one more run" driving game on real OpenStreetMap streets. The owner wants the
whole quest catalogue (§8 of the quests design) eventually; this milestone adds the three they
picked next, each a different feel:

- **Taxi!** — read your passenger and drive the way they like.
- **Runaway pup** — a hunt: find and corner a dog with only rough hints.
- **Street race** — a fixed course per city, beat your own ghost.

Success: each is understandable from its picker card, fun within a minute, and adds a reason to
replay (tips, pups caught, a best time to beat).

## 2. Goals, non-goals, anti-goals
**Goals**
- Three new quest plug-ins (`QuestDef`): `taxi`, `pup`, `race`, in the picker and in Surprise me.
- Taxi drives a yellow cartoon taxi (hand-drawn SVG, like the tank); pup and race use the scooter.
- Race keeps a best time and a ghost of the best run per city/place.

**Non-goals**
- Multiplayer, team quests, other catalogue quests.
- Several race courses per city (one fixed course each, for now).
- Sound.

**Anti-goals**
- Rules that need a manual: every quest must be clear from its card + HUD line.
- Frustration: the pup must always be catchable by a player who corners it; race gates must be
  passable on the road; no quest may soft-lock (unreachable stop, pup stuck off the road graph).
- Scary or unkind content: family-friendly cartoon tone (passengers are funny, the pup is happy).

## 3. Approaches
| Option | Trade-off |
|---|---|
| **A (chosen)** New `QuestDef` plug-ins on the existing quest system, adding only the small extensions they need (tick context, a save slot for race records). | Each quest is a self-contained file with tests; the core loop barely changes. |
| B A separate "mini-game" scene per quest. | Freer, but duplicates driving, HUD, fog and results; breaks the multiplayer-ready shape. |

One sensible way: the quest system was built for this, and Monster mayhem proved it handles
quests with moving things (`tick`). B was dropped.

## 4. Shared changes
- `QuestKind` gains `'taxi' | 'pup' | 'race'`; `QUESTS` registry, picker cards (title, one-line
  blurb, icon), Surprise me pool and `Settings.quest` validation include them.
- **Tick context** (`QuestDef.tick`) gains `speed` (m/s, signed) and `bumped` (a crash happened
  this frame, the same event that costs time today). Fight ignores them.
- **Goal arrows:** quests may hide arrows. Pup shows none; taxi/race use the stops as today.
- **Vehicle skin:** the scene picks the drawing by quest kind: tank (fight), taxi (taxi), scooter
  (others). Taxi art follows the tank pattern: SVG in `src/render/`, rasterised in `preload`.
- **Results lines** come from each quest's `result()` as now.

## 5. Taxi!
**Flow.** 4-minute shift. One passenger at a time: a pickup stop at a reachable POI near you
(80–400 m), then a dropoff 300–900 m away (reuse `reachable` / `stopFor`). Deliver → next fare
appears. Ends on time-out; never "fails" (0 fares = 0 stars).

**Passengers.** Each has a cartoon face on the pickup marker and a type, picked at random:
| Type | Tip starts | Tip changes | Speech lines (examples) |
|---|---|---|---|
| In a hurry | 10 | −1 per 4 s riding | "Faster! I'm late!" / "Tick tock!" |
| Carsick | 10 | −2 per crash; −1 per sharp turn at speed | "Ugh… gently!" / "My tummy!" |
| Party fan | 2 | +1 per 2 s above 75% of top speed (max 15) | "Wheee!" / "Faster, faster!" |

A "sharp turn at speed" = heading change > 60°/s while speed > 8 m/s, counted at most once per
second. Tips never go below 0. A speech bubble shows the passenger's mood line when their tip
changes (throttled to one bubble per 3 s).

**Fare** = 5 + 1 per 100 m of straight-line pickup→dropoff distance (rounded) + tip.
**Coins** = total fares. **Stars** by total fares: ≥ 60 → 3, ≥ 35 → 2, ≥ 15 → 1.
**HUD** task: "Pick up the passenger" / "Drop off at <place>"; badge: "🚕 fares · tip".
**Results lines:** "N passengers, M coins in fares", "Best tip: X".
Chaos on (traffic is part of being a taxi).

## 6. Runaway pup
**Flow.** 4 minutes, catch 3 pups. One pup at a time; the next escapes from a new spot
150–300 m away when one is caught. Success = 3 caught before time-out.

**The pup** walks the road graph like monsters (`stepToward`/`roadGraph`), as plain quest data:
- Wanders: picks a random road node 60–200 m away, trots there at 4 m/s, sniffs 1–2 s, repeats.
- Flees when you're within 35 m: runs to the neighbouring node that is furthest from you, at
  9 m/s (top scooter speed is 14 m/s, so you can catch it on a straight; it out-turns you at
  corners). After 6 s of fleeing it gets tired: 5 m/s for 3 s, then sniffs for 1.5 s and goes
  back to wandering (and flees again if you're still within 35 m). *(designer's call)*
- Fleeing never reverses onto the node it just left unless it's a dead end, so it doesn't bounce
  at junctions; at a dead end it must turn back past you — that's how cornering works.
  "Always catchable" means both: the scooter is faster on a straight, and tired spells and dead
  ends let a player who keeps chasing close in. Tests prove a chasing player catches it within
  60 s on the Hanoi map from several starts. *(designer's call)*
- Caught when you're within 4 m. A heart poof; counter +1.
- Never leaves the road graph; a pup on a dead end can be cornered.

**Hints, no arrow.**
- Warmer/colder: the HUD badge says "🔥 Warmer" / "❄️ Colder" / "Same" from the change in
  distance over the last 2 s (± 3 m dead-band).
- "Woof!": every 5 s a bubble pops on the map within 25 m of the pup (random offset) and on the
  radar edge in its direction. Within 60 m the pup itself is drawn (and visible through fog).

**Coins** = 15 per pup + 2 × whole seconds left if all 3 caught. **Stars** (success only) by time
left: ≥ 50% → 3, ≥ 25% → 2, else 1. **Results lines:** "Caught N/3 pups".
Chaos on.

## 7. Street race
**Course.** Fixed per map: generated deterministically from the map (not the run seed), so the
same city/place always gives the same course. 6–8 gates along roads, ~1.2–2 km total road
distance, start gate near the middle of the map. Built from the road graph: walk from the start
node picking far nodes, each gate 150–300 m (road distance) from the last, not revisiting within
40 m. If a map can't fit 6 gates, use as many as fit (min 3); otherwise fall back to classic.

**Flow.** Countdown "3, 2, 1, Go!" (vehicle held). Race time = real driving time from "Go!";
crashes cost only the speed you lose, not extra seconds, so the ghost and target time stay true.
*(designer's call)* Clock counts up. Gates in order; the next gate
is the only active stop (arrow + marker), the one after shown faintly. Pass = within 12 m of the
gate point. Finish = last gate. A 5-minute cap ends a run (no stars).

**Ghost.** While racing, sample your position every 0.1 s. On finishing faster than the saved
best, save `{ timeSec, path, course }` (path as rounded x,y pairs, ≤ 3000 samples; `course` = a
fingerprint of the gate positions) in the save under `raceBest[cityOrPlaceId]`. Anywhere maps are
re-downloaded each visit and OpenStreetMap can change, so a record whose fingerprint doesn't
match today's course is ignored (and replaced by the next finish). *(designer's call)* Next time a see-through scooter replays the best run in sync with the
clock. No ghost on a first run.

**Target time** = course road length / 9 m/s (rounded up to 5 s). **Stars:** finish ≤ target → 3,
≤ 1.25× → 2, finished → 1. **Coins** = 20 + 10 per star; +15 for a new best (the first finish on a map counts as one, as
Combo's best chain does). Not finishing within 5 minutes pays 0. `result()` can't see the save,
so the scene adds the new-best bonus and saves the record, as it does for Combo's best chain.
*(designer's call)*
**HUD:** task "Gate n/N"; badge: elapsed time and "Best m:ss". **Results:** time, target, best,
"New best!" when it is. Chaos off (fair, repeatable laps).

## 8. Saves
- `SaveData.raceBest?: Record<string, { timeSec: number; path: number[]; course: string }>` — validated like
  other optional fields; bad data is dropped, not fatal.
- `Settings.quest` accepts the three new kinds.

## 9. Constraints
- TypeScript strict, Phaser 3.90, Vitest; quest logic stays plain data + pure functions, tested
  without Phaser, deterministic from the quest seed (course: from the map).
- Run start stays fast (< 50 ms) on the three bundled cities and Anywhere maps.
- Works at phone widths (≥ 360 px): bubbles and badges must not overlap the radar/menu.

## 10. Left to the builder
- Passenger and pup art details (SVG, matching the monster art style).
- Exact speech lines beyond the examples; picker card icons.
- How the ghost is interpolated between samples.
- Whether the radar (fight) is reused for the pup's "Woof!" direction or a simple edge marker.
