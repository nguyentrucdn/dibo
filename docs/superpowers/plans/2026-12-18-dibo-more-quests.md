# More Quests (Taxi!, Runaway pup, Street race) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add three quest types — Taxi!, Runaway pup, Street race — to Dibo's quest picker and Surprise me.

**Architecture:** Each quest is a `QuestDef` plug-in in `src/game/quests/` holding plain-data state on `QuestState` (like `fight`). The run loop gains a few small hooks (tick context, hold, no time penalties, arrive radius). Drawing lives in `RunScene`/`hud.ts` and hand-drawn SVG art in `src/render/`, following the monster/tank pattern.

**Tech Stack:** TypeScript (strict), Phaser 3.90, Vite, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-dibo-more-quests-design.md`

## Global Constraints

- Quest logic: plain data + pure functions, no Phaser imports, deterministic from the quest seed (`takeRng(q)`); race course deterministic from the map only.
- Family-friendly cartoon tone; every quest understandable from its picker card + HUD line.
- Run start < 50 ms on the bundled cities (Hanoi, Amsterdam, Lisbon).
- Phone widths ≥ 360 px: nothing new overlaps the radar, badge or menu.
- SVG art: ASCII only, loaded in `RunScene.preload` via `svgDataUri` (`src/render/tankArt.ts`), rasterised at 4× for crispness.
- Existing quests (classic, batch, combo, fight) keep their behaviour; the full suite stays green after every task (`npx vitest run`), plus `npx tsc --noEmit` and `npm run build` before each commit.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; author is the repo-local config. Never push without asking.

## Review Focus

1. **Eight picker cards on a 360×640 phone** — all must fit and be tappable (Task 1: `pickerLayout` test).
2. **Taxi on a map with no usable pickups** — must end cleanly, not crash or hang (Task 1: tiny-map test).
3. **Pup on a tiny road network (one dead-end road)** — positions stay finite and on the road; a chasing player still catches it (Task 3: yard-map test).
4. **Race on a map too small for 3 gates** — falls back to Classic (Task 5: tiny-map test).
5. **Corrupt or out-of-date race records in the save** — ignored, never fatal (Task 6: save tests).

---

### Task 1: Taxi! — quest logic, registration and picker

**Files:**
- Create: `src/game/quests/taxi.ts`
- Modify: `src/game/quests/types.ts`, `src/game/quests/index.ts`, `src/game/run.ts` (tick ctx), `src/game/save.ts` (`QUEST_KINDS`), `src/scenes/QuestScene.ts`, `src/strings.ts`
- Test: `tests/game/quests/taxi.test.ts`, `tests/game/save.test.ts`, `tests/scenes/pickerLayout.test.ts`

**Interfaces:**
- Produces:
  - `QuestKind` gains `'taxi'` (and Tasks 3/5 add `'pup'`, `'race'`).
  - `QuestDef.tick` ctx becomes `{ pos: Vec2; heading: number; fire: boolean; speed: number; crashed: boolean }` — `crashed` is the same event that costs `BUMP_PENALTY_SEC` in `stepRun` (after its 1 s cooldown).
  - `export type RiderKind = 'hurry' | 'carsick' | 'party'`
  - `export type TaxiState = { rider: RiderKind; tip: number; tipClock: number; turnCooldown: number; lastHeading: number; fares: number; served: number; bestTip: number; bubble: { text: string; ttl: number } | null; bubbleCooldown: number }` on `QuestState.taxi?`
  - `taxi.ts` exports `TAXI_TIME_SEC = 240`, `PICKUP_MIN_M = 80`, `PICKUP_MAX_M = 400`, `DROP_MIN_M = 300`, `DROP_MAX_M = 900`, `fareFor(distM: number, tip: number): number`, `taxiStars(fares: number): 0|1|2|3`, `RIDERS: Record<RiderKind, { startTip: number }>`.
  - `src/scenes/pickerLayout.ts`: `pickerLayout(H: number, n: number): { cardH: number; gap: number; top: number }` (pure, no Phaser).

- [ ] **Step 1: Write the failing tests** (`taxi.test.ts`, using the Hanoi map + a tiny map, like `fight.test.ts`)
  - `starts a 4-minute shift with one active pickup 80–400 m away (or the nearest reachable one)`: `q.totalTimeSec === 240`, exactly one `active` pickup, its dropoff `waiting` and 300–900 m from the pickup (straight line).
  - `rider types start with their tip`: hurry 10, carsick 10, party 2 (`RIDERS`).
  - `fare = 5 + 1 per 100 m (rounded) + tip`: `fareFor(640, 7) === 5 + 6 + 7`.
  - `in a hurry: the tip drops 1 every 4 s riding, never below 0`: after pickup, tick 8 s at 5 m/s → tip 8; tick 60 s → 0.
  - `carsick: a crash costs 2; a sharp turn at speed costs 1, at most once a second`: tick with `crashed: true` once → −2; heading changing 90°/s at 10 m/s for 3 s → −3 total; same turn at 6 m/s → no change.
  - `party fan: +1 every 2 s above 75% of top speed (10.5 m/s), max 15`.
  - `delivering pays the fare, counts the passenger, and brings the next pickup near you`: `onArrive` on the dropoff → `counters.fares` up by `fareFor(...)`, `served` +1, `bestTip` tracked, a new active pickup 80–400 m from the drop (fallback: any reachable).
  - `a bubble shows the rider's line when the tip changes, at most every 3 s`.
  - `the shift ends at time-out; stars by fares ≥ 60/35/15`: `taxiStars(60) === 3`, `(35) === 2`, `(15) === 1`, `(14) === 0`; result lines `[STRINGS.taxiLine(n, fares), STRINGS.taxiBestTip(best)]`, `coins === fares`, `success === fares > 0`.
  - `no usable pickups (tiny map): the shift ends at once with 0 stars` — `over === 'exhausted'` after the first tick, no throw.
  - `save.test.ts`: `loadSettings` keeps `quest: 'taxi'`; `resolveQuest('surprise', rng)` can return `'taxi'`.
  - `pickerLayout.test.ts`: for `H` in `[640, 740, 900]` and `n = 8`: `cardH >= 48`, `cardH <= 72`, `top + n * (cardH + gap) <= H - 40`.

- [ ] **Step 2: Run** `npx vitest run tests/game/quests/taxi.test.ts tests/game/save.test.ts tests/scenes/pickerLayout.test.ts` — Expected: FAIL (module/exports missing).

- [ ] **Step 3: Implement**
  - `types.ts`/`index.ts`: add kind, state, tick ctx fields; register `taxi`.
  - `run.ts`: compute `crashed` (the cooldown-gated bump) and pass `speed: s.vehicle.speed, crashed` to `def.tick`.
  - `taxi.ts`: pickups from `PICKUP_KINDS` POIs via `reachable`/`stopFor`; rider type from `takeRng(q)`; tip rules exactly as the tests; sharp turn = |Δheading|/dt > π/3 while speed > 8 m/s; tips integer, clamp 0..15 for party, ≥ 0 for all; bubble text from `STRINGS.riderLines[rider]` (pick via `takeRng`), ttl 2 s. `hud`: task `taxiPickup` / `taxiDropoff(poi.name)`, badge `taxiBadge(fares, tip)` (tip shown only while riding). Chaos on.
  - `save.ts`: `QUEST_KINDS` gains `'taxi'`.
  - `QuestScene.ts`: card `{ choice: 'taxi', title: STRINGS.questTaxi, blurb: STRINGS.questTaxiBlurb }`, layout from `pickerLayout(H, cards.length)` (cardH = clamp((H − 130)/n − gap, 48, 72), gap 12 → 8 when tight).
  - `strings.ts` (exact copy):
    - `questTaxi: 'Taxi!'`, `questTaxiBlurb: 'Pick up passengers and drive the way they like for big tips.'`
    - `taxiPickup: 'Pick up the passenger'`, `taxiDropoff: (place) => \`Drop off at ${place}\``
    - `taxiBadge: (fares, tip?) => tip === undefined ? \`🚕 ${fares}\` : \`🚕 ${fares} · tip ${tip}\``
    - `taxiLine: (n, coins) => \`${n} passengers, ${coins} coins in fares\``, `taxiBestTip: (t) => \`Best tip: ${t}\``, `taxiTitle: 'Shift over'`
    - `riderLines: { hurry: ['Faster! I\'m late!', 'Tick tock!'], carsick: ['Ugh… gently!', 'My tummy!'], party: ['Wheee!', 'Faster, faster!'] }` (use the ASCII `...` if the string must stay ASCII; UI strings may use `…`).

- [ ] **Step 4: Run** the three test files, then `npx vitest run` and `npx tsc --noEmit` — Expected: all PASS.

- [ ] **Step 5: Commit** — `feat: Taxi! quest — passengers with moods, fares and tips`

### Task 2: Taxi! — taxi skin, passenger faces, speech bubbles

**Files:**
- Create: `src/render/taxiArt.ts`
- Modify: `src/scenes/RunScene.ts` (preload, vehicle skin, pickup marker face, bubble), `src/scenes/RunScene.ts` `finish()` title
- Test: `tests/render/taxiArt.test.ts`

**Interfaces:**
- Consumes: `TaxiState`, `RiderKind` (Task 1).
- Produces: `TAXI_SVG: string` (top-down, facing +x, 128×128, same PX_PER_UNIT = 20 as the tank, ≈ the scooter's footprint), `RIDER_SVG: Record<RiderKind, string>` (64×64 cartoon faces), `riderTexture(k: RiderKind): string`.

- [ ] **Step 1: Write the failing test** `taxiArt.test.ts`: every SVG matches `/^<svg [^>]*viewBox=/`, is ASCII, round-trips through `svgDataUri`; `RIDER_SVG` has a key per `RiderKind`; texture keys unique.
- [ ] **Step 2: Run** `npx vitest run tests/render/taxiArt.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**
  - Art: yellow cab with a black-and-white checker stripe, roof "TAXI" sign, windows, headlights; faces: hurry (sweat drop, wristwatch), carsick (green cheeks, swirly eyes), party (party hat, big grin).
  - `RunScene`: vehicle skin chosen by kind (`fight` → tank, `taxi` → taxi image, else scooter); the active pickup marker draws the rider face above it (upright, `setRotation(-camRot)`); a speech bubble (white rounded rect + Phaser text, upright, above the vehicle) while `quest.taxi.bubble` is live; result title `STRINGS.taxiTitle` for taxi.
- [ ] **Step 4: Verify** — `npx vitest run`, `npx tsc --noEmit`, `npm run build` PASS; in the browser (dev server, `window.__dibo`): start a taxi run in Hanoi, screenshot map view and follow view at a phone width (390×844) — taxi drawn, face on the pickup, bubble readable and not over the badge/radar.
- [ ] **Step 5: Commit** — `feat: yellow taxi, passenger faces and speech bubbles`

### Task 3: Runaway pup — quest logic

**Files:**
- Create: `src/game/quests/pup.ts`
- Modify: `src/game/quests/types.ts`, `src/game/quests/index.ts`, `src/game/save.ts`, `src/scenes/QuestScene.ts`, `src/strings.ts`
- Test: `tests/game/quests/pup.test.ts`

**Interfaces:**
- Consumes: `roadGraph`, `nearestNode`, `flowFieldTo` (`src/game/quests/roadGraph.ts`); tick ctx (Task 1).
- Produces:
  - `export type PupMode = 'wander' | 'sniff' | 'flee' | 'tired'`
  - `export type PupState = { pos: Vec2; from: number; to: number; goal: number; mode: PupMode; modeSec: number; fleeSec: number; caught: number; woof: { pos: Vec2; ttl: number } | null; woofInSec: number; hint: 'warmer' | 'colder' | 'same'; hintClock: number; lastDist: number }` on `QuestState.pup?`
  - `pup.ts` exports `PUP_TIME_SEC = 240`, `PUPS = 3`, `WANDER_SPEED = 4`, `FLEE_SPEED = 9`, `TIRED_SPEED = 5`, `FLEE_M = 35`, `CATCH_M = 4`, `SEE_M = 60`, `WOOF_EVERY_SEC = 5`, `WOOF_JITTER_M = 25`, `FLEE_MAX_SEC = 6`, `TIRED_SEC = 3`.

- [ ] **Step 1: Write the failing tests** (`pup.test.ts`; Hanoi map + the fight tests' "yard" map: one road y = 0, x −200..400)
  - `starts with a pup 150–300 m away on the road, 4 minutes, no stops (so no arrow)`: `q.stops.length === 0`, `totalTimeSec === 240`.
  - `wanders at 4 m/s between road nodes and sniffs 1–2 s at each goal` (speed measured over 1 s while `mode === 'wander'` ≈ 4 ± 0.2).
  - `flees at 9 m/s when you're within 35 m, never doubling back at a junction` (record its node sequence while fleeing on Hanoi: no `a→b→a` unless `b` has one neighbour).
  - `after 6 s fleeing it tires: 5 m/s for 3 s, then sniffs 1.5 s, then wanders` (flees again if you're within 35 m).
  - `catching (within 4 m) counts it and frees the next pup 150–300 m away`; `3 caught → over 'complete'`.
  - `a chasing player catches it within 60 s` — from 5 seeded starts on Hanoi, a scripted chaser moving at 14 m/s straight at the pup along the road graph (use `stepToward` toward the pup's node) catches it in ≤ 60 s each time.
  - `Review Focus 3 — tiny road (yard map): pup positions stay finite and on the road; the chaser catches it within 60 s`.
  - `warmer/colder from the distance change over 2 s with a ±3 m dead-band`.
  - `a woof pops every 5 s within 25 m of the pup`.
  - `result`: success → coins `15 × caught + 2 × floor(timeLeft)`, stars by time left ≥ 50% → 3, ≥ 25% → 2, else 1; time-out → `success: false`, stars 0, coins `15 × caught`, lines `[STRINGS.pupLine(caught)]`.
  - `hud`: task `pupTask(caught)`, badge from hint (`pupWarmer` / `pupColder` / `pupSame`).
- [ ] **Step 2: Run** `npx vitest run tests/game/quests/pup.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `pup.ts` (register, `QUEST_KINDS`, picker card). Movement walks edge `from → to`; on reaching `to`:
  - wander: next node toward `goal` by `flowFieldTo(g, [goal])`; at `goal` → sniff 1–2 s, then new goal 60–200 m away.
  - flee: neighbour of `to` maximising distance to the player, excluding `from` unless it's the only neighbour.
  Strings (exact): `questPup: 'Runaway pup'`, `questPupBlurb: 'Three pups got loose! Follow the woofs and catch them.'`, `pupTask: (n) => \`Catch the runaway pup (${n}/3)\``, `pupWarmer: '🔥 Warmer'`, `pupColder: '❄️ Colder'`, `pupSame: 'Same'`, `pupLine: (n) => \`Caught ${n}/3 pups\``, `woof: 'Woof!'`, `pupTitle: 'Pup patrol'`.
- [ ] **Step 4: Run** pup tests, full suite, `tsc` — PASS.
- [ ] **Step 5: Commit** — `feat: Runaway pup quest — find and catch three escaped pups`

### Task 4: Runaway pup — pup art, woofs, radar

**Files:**
- Create: `src/render/pupArt.ts`
- Modify: `src/scenes/RunScene.ts`, `src/ui/hud.ts` (`drawRadar` for pup)
- Test: `tests/render/pupArt.test.ts`

**Interfaces:**
- Consumes: `PupState`, `SEE_M` (Task 3); `monsterPose`-style idle helper pattern (`src/render/monsterArt.ts`).
- Produces: `PUP_SVG: string` (128×128 upright cartoon puppy: floppy ears, wagging tail, collar with a tag), `pupPose(mode: PupMode, t: number): { sx: number; sy: number; dy: number; rot: number }`.

- [ ] **Step 1: Write the failing test** `pupArt.test.ts`: SVG valid/ASCII/round-trip; `pupPose` bounded like `monsterPose` (|sx−1|, |sy−1| ≤ 0.1, |dy| ≤ 0.8, |rot| ≤ 0.15) for every mode; flee bounces faster than wander (more zero crossings of `dy` per second).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**: the pup sprite is drawn only within `SEE_M` of the vehicle, above the fog layer, upright, facing its walk direction; the woof bubble ("Woof!" text in a bubble) at `woof.pos` while live, above the fog; the radar (`drawRadar`) also runs for pup runs, showing only the live woof as a yellow ring blip (no pup position); result title `STRINGS.pupTitle`.
- [ ] **Step 4: Verify** suite/tsc/build PASS; browser screenshots (desktop + 390×844): woof bubble and radar blip visible, pup visible when near, hint badge reads Warmer/Colder while driving.
- [ ] **Step 5: Commit** — `feat: cartoon pup, woof bubbles and radar hints`

### Task 5: Street race — course, countdown, race time

**Files:**
- Create: `src/game/quests/race.ts`
- Modify: `src/game/quests/types.ts`, `src/game/quests/index.ts`, `src/game/run.ts`, `src/game/save.ts`, `src/scenes/QuestScene.ts`, `src/strings.ts`
- Test: `tests/game/quests/race.test.ts`, `tests/game/run.test.ts`

**Interfaces:**
- Consumes: `roadGraph`, `flowFieldTo` (road distances), `classic` (fallback).
- Produces:
  - `QuestDef` gains optional `holding?(q: QuestState): boolean` (while true, `stepRun` doesn't move the vehicle, run chaos or the clock; it still calls `tick`), `noTimePenalties?: boolean` (crashes and chaos cost no seconds), `arriveM?: number` (stop radius; default `ARRIVE_M` 15).
  - `export type RaceState = { gates: Vec2[]; next: number; countdown: number; raceSec: number; path: number[]; sampleClock: number; course: string; targetSec: number; bestSec?: number }` on `QuestState.race?`
  - `race.ts` exports `raceCourse(map: MapData): { gates: Vec2[]; lengthM: number } | null` (deterministic, null if < 3 gates fit), `courseKey(gates: Vec2[]): string` (fingerprint: gates rounded to 1 m, joined), `targetFor(lengthM: number): number` (`ceil(lengthM / 9 / 5) * 5`), `RACE_CAP_SEC = 300`, `GATE_M = 12`, `SAMPLE_SEC = 0.1`, `MAX_SAMPLES = 3000`, `COUNTDOWN_SEC = 3`, `fmtTime(sec: number): string` (`m:ss`).

- [ ] **Step 1: Write the failing tests**
  - `race.test.ts`:
    - `the course is the same every time for the same map, different seeds` (`raceCourse(hanoi)` deep-equals itself; `race.start(henv, 1)` and `(henv, 99)` give the same gates).
    - `6–8 gates, each 150–300 m of road from the last, ~1.2–2 km total, none within 40 m of an earlier one, first near the map middle` (for Hanoi, Amsterdam, Lisbon).
    - `gates are stops in order: only the next is active, labelled with its number`.
    - `countdown holds the scooter for 3 s, then race time counts real time from "Go!"`.
    - `crashes add no seconds` (with `crashed: true` ticks, `raceSec` equals elapsed driving time).
    - `passing a gate (within 12 m) activates the next; the last finishes the race` (`over === 'complete'`).
    - `the path samples your position every 0.1 s (x,y rounded to 0.1 m), at most 3000 samples`.
    - `5 minutes without finishing ends the race: 0 stars, 0 coins, line STRINGS.raceDnf`.
    - `stars vs target: ≤ target → 3, ≤ 1.25× → 2, else 1; coins 20 + 10 per star`; lines `[raceTime(fmt), raceTarget(fmt)]`.
    - `hud: countdown shows '3','2','1','Go!' as the task; then 'Gate n/N'; badge ⏱ time (and Best when bestSec set)`.
    - `Review Focus 4 — a map too small for 3 gates (the yard) falls back to Classic`: `race.start(yenv, 1).quest.kind === 'classic'`.
    - `course start is under 50 ms` (time `raceCourse` on Hanoi after one warm-up call).
  - `run.test.ts`: `holding freezes the vehicle and the clock but still ticks the quest`; `noTimePenalties: crashes cost no seconds`; `arriveM overrides the stop radius`.
- [ ] **Step 2: Run** `npx vitest run tests/game/quests/race.test.ts tests/game/run.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**
  - `run.ts`: the three hooks. `holding`: skip vehicle sub-steps, chaos, clock and penalties; still call `tick`. `noTimePenalties`: `penalty = 0`. Arrival radius `def.arriveM ?? ARRIVE_M`.
  - `race.ts`: course from the road graph — start node nearest the map centre `{0,0}` with ≥ 2 neighbours; repeatedly pick, among nodes 150–300 m of road away (Dijkstra from the current gate via `flowFieldTo(g, [cur])`), the one farthest (straight line) from all earlier gates and ≥ 40 m from each; stop at 8 gates or 2 km; null if < 3. Gates become stops with synthetic POIs `{ id: 'gate-n', name: \`Gate ${n}\`, kind: <a PoiKind that renders neutrally>, pos, tags: {} }`, `num: n`. Start = the first gate's position facing the second. `noChaos: true`, `noTimePenalties: true`, `arriveM: GATE_M`.
  - `save.ts` `QUEST_KINDS` gains `'race'`; picker card; strings (exact): `questRace: 'Street race'`, `questRaceBlurb: 'Race through the gates and beat your own ghost.'`, `raceTask: (n, of) => \`Gate ${n}/${of}\``, `raceGo: 'Go!'`, `raceBadge: (t, best?) => best ? \`⏱ ${t} · Best ${best}\` : \`⏱ ${t}\``, `raceTime: (t) => \`Time ${t}\``, `raceTarget: (t) => \`Target ${t}\``, `raceBest: (t) => \`Best ${t}\``, `raceDnf: "Didn't finish in 5 minutes"`, `raceTitle: 'Finish!'`, `raceDnfTitle: 'Out of time'`.
- [ ] **Step 4: Run** both test files, full suite, `tsc` — PASS.
- [ ] **Step 5: Commit** — `feat: Street race quest — a fixed course of gates per city`

### Task 6: Street race — best times, ghost, results

**Files:**
- Modify: `src/game/save.ts`, `src/scenes/RunScene.ts`
- Test: `tests/game/save.test.ts`

**Interfaces:**
- Consumes: `RaceState`, `courseKey`, `fmtTime` (Task 5).
- Produces:
  - `SaveData.raceBest?: Record<string, { timeSec: number; path: number[]; course: string }>`
  - `bestRaceFor(s: SaveData, cityId: string, course: string): { timeSec: number; path: number[] } | null` — null when missing or the course fingerprint differs.
  - `recordRace(s: SaveData, cityId: string, course: string, timeSec: number, path: number[]): { save: SaveData; best: number; isNewBest: boolean }` — first finish counts as new best; a mismatched old record is replaced.

- [ ] **Step 1: Write the failing tests** (`save.test.ts`)
  - `recordRace: the first finish is a new best; slower doesn't replace; faster does`.
  - `bestRaceFor ignores a record for a different course`; `recordRace replaces it on the next finish (isNewBest)`.
  - `Review Focus 5 — a corrupt raceBest entry (missing course, non-numeric path, NaN time) is dropped by loadSave without losing the rest of the save`.
- [ ] **Step 2: Run** `npx vitest run tests/game/save.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**
  - `save.ts`: validation drops bad `raceBest` entries individually (the rest of the save loads).
  - `RunScene.create`: for a race, set `quest.race.bestSec` from `bestRaceFor` and keep the ghost path; draw a see-through (alpha 0.45) scooter that replays the path at `quest.race.raceSec` (interpolate between samples; heading from the segment direction); hide it after its last sample.
  - `RunScene.drawDynamic`: in a race, draw only the active gate and the one after it (faint), not every waiting gate; the countdown task text is shown large in the middle of the screen while `holding`.
  - `RunScene.finish`: for a completed race, `recordRace(...)`; lines `[raceTime, raceTarget, raceBest(best)]` + `newBest` when new; coins + 15 when new best; title `raceTitle` / `raceDnfTitle`.
- [ ] **Step 4: Verify** suite/tsc/build PASS; browser: finish a race (drive it with `window.__dibo`, or teleport the vehicle through the gates), start another — ghost visible and moving from "Go!", Best shown in the badge, results show New best when faster.
- [ ] **Step 5: Commit** — `feat: race best times with a ghost replay`

---

## Final checks (after Task 6)
- `npx vitest run`, `npx tsc --noEmit`, `npm run build` all pass.
- Browser at 390×844 and 900×700: picker shows 8 cards that fit; one run of each new quest in Hanoi.
