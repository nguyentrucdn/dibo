# Dibo — Quests (and the road to multiplayer) — Design

*Date: 2026-12-18 · Status: awaiting owner approval*
*Builds on: `2026-12-17-dibo-design.md` (milestone 1) and the work shipped since (menu, three cities,
Anywhere places, follow view, easier driving, longer timers).*

## 1. Intent

Dibo is a casual time-killer: short delivery runs through real OpenStreetMap streets, with silly
(SFW) chaos in the way. Every run today is the same shape: one pickup, one dropoff. This project
adds **variety of quests** so "one more run" stays fresh, and lays the foundation for
**playing with friends** later.

The owner wants, eventually:
- **All twelve-plus quest types** listed in §8, starting with **Batch run** and **Combo chain**.
- **Multiplayer**: a player creates a game; others join with a **game id or invite link**. Modes:
  **free-for-all** (best individual score) and **two teams** taking on a challenge; later a
  **war mode** where players interfere with each other directly.

This document designs **milestone 2**: the quest system, the quest picker, and the first two new
quest types. Multiplayer and the other quest types are recorded (§7, §8) so milestone 2 doesn't
block them, but they are not built now.

### Changes to the original design
- Multiplayer moves from *non-goal* to *roadmap* (built in a later milestone).
- Run length: the original "1–3 minutes" is superseded. The owner asked for more time; a classic
  run is now typically ~6 minutes, with timers that scale with distance (`timeLimitFor`,
  `pickupTimeFor` in `src/game/orders.ts`). New quest types use the same generous pace
  (~4 m/s straight-line).

## 2. Goals, non-goals, anti-goals (milestone 2)

**Goals**
- A **general quest system**: a run is driven by a quest plug-in, not hard-coded to one order.
- **Classic** (today's run) re-expressed as a quest plug-in with **identical behaviour**.
- **Batch run** and **Combo chain**, playable in every city including Anywhere places.
- A **quest picker** after choosing a city; the choice is remembered.

**Non-goals (this milestone)**
- Multiplayer, networking, game ids, servers.
- The other quest types in §8.
- New chaos events, new vehicles, new cities.

**Anti-goals**
- Breaking or changing how Classic plays (timers, scoring, fact cards, chaos, fog, saves).
- Quest rules that need reading a manual: every quest must be understandable from its picker card
  (one line) and the HUD.
- Losing existing saves (old saves must still load).
- Anything non-SFW.

## 3. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | **General quest system**: a run holds a list of *stops* (pickups/dropoffs, each with a status); each quest type is a small plug-in deciding which stops to create, what happens on arrival, timers and scoring. Same plug-in pattern the chaos events already use (`ChaosDef`). | Most up-front work: the core of `run.ts` is restructured and its tests re-homed. In return, every later quest type is a new plug-in, and contested multiplayer orders are just stops several players race to. |
| B | Special-case branches in the current run code (`if batch … if combo …`). | Fastest for two modes; each later type adds branches; multiplayer would force a rewrite of the same code. |
| C | Stretch the existing order (batch = one order with three dropoffs; combo = classic runs chained with a carried multiplier). | Smallest change, but stops scaling after these two; lost tourist, ice cream and contested orders don't fit. |

The owner chose **A** because all quest types and multiplayer are wanted; A is the only path where
those arrive without reworking the same code again.

## 4. Milestone 2 design

### 4.1 Quest system

- A **stop** is a place the player must reach: `{ id, role: 'pickup' | 'dropoff', poi, target, status, label }`
  where `target` is the drivable point (as `poiTarget` gives today), `status` is
  `'waiting' | 'active' | 'done'` (only `active` stops show arrows/markers and can be reached).
  Arriving = within `ARRIVE_M` (15 m) of an active stop's target, as today.
- A **quest plug-in** (`QuestDef`) provides:
  - `kind`, picker `title` and one-line `blurb`;
  - `start(...)` → initial quest state (its stops, timer, any counters), using the run's seeded RNG;
  - `onArrive(state, stop)` → next state (mark done, activate others, add new stops, adjust timer);
  - `onTimeout(state)` → whether the run ends and how it's scored;
  - `result(state)` → stars, coins, summary lines for the results screen, optional fact card.
- `RunState` keeps everything not quest-specific exactly as now: vehicle, fog, chaos, package mood,
  bump cooldown, elapsed time. The quest owns: stops, the clock (`timeLeftSec`, total), and its counters.
- **Shape rules for the future** (so §7 and §8 fit later without a rewrite):
  - Quest state is **plain data** (no Phaser objects, no functions), so it can later be sent over the
    network or saved.
  - Quest logic is **pure**: a function of (state, input events, dt, seeded RNG). No `Math.random`,
    no clocks.
  - Stops have **stable ids** (needed later to say "player 2 claimed stop s7").
  - Stops may be **added during a run** (combo needs this now; contested orders need it later).
- **Chaos** keeps working as today. For quests whose run length isn't known up front (combo), chaos
  is rolled **per order**: each new order rolls `pickChaos` against that order's timer, with start
  times measured from the start of that order. *(Designer's call:)* when a new order starts, events
  from the previous order that **haven't started yet are dropped**; events already active (rush hour,
  ducks, a sleeping cat) carry on and end as they normally would. So hazards don't pile up as the
  chain grows.
- **Maps that can't meet a quest's distance rules** *(designer's call)*: quests degrade gracefully,
  never throw and never grey out in the picker:
  - **Batch:** relax the spacing step by step (200/100 m → 100/50 m → no minimum), then fewer drops
    (down to 2). If even 2 can't be found, fall back to a Classic run, with a note on the
    results screen.
  - **Combo:** if no pickup lies 150–400 m away, widen the search to the whole map. If no order at all
    can be made, the chain ends with "No more orders around here" (scored as a normal chain end, not a
    timeout).
  - **Classic:** unchanged (the Anywhere playability check already guarantees one order).

### 4.2 Classic (ported)
Same rules as today: one pickup then one dropoff; total time = `pickupTimeFor(start→pickup)` +
`timeLimitFor(pickup→dropoff)`; scoring via `scoreRun`; 25% featured-landmark dropoffs with fact
cards; fog and saves unchanged. **All existing run tests must keep passing in meaning** (they may
move to call the Classic plug-in).

### 4.3 Batch run
- **Card:** "Batch run — grab 3 orders at once, deliver them in any order."
- **Setup:** one pickup (shop / food / market, reachable). **3 dropoffs** (4 from level 4 up),
  distinct POIs, each ≥ 200 m from the pickup and ≥ 100 m from each other; any may be a featured
  landmark (same 25% rule per drop).
- **Flow:** reach the pickup → all dropoffs become active at once → deliver in any order.
- **Clock:** one clock for the whole run: `pickupTimeFor(start→pickup)` + `timeLimitFor(route)`,
  where `route` is the straight-line length of a nearest-neighbour tour pickup → drops. (The upper
  clamp of `timeLimitFor` must not starve long batches: use the formula `route/4 + 40` with the cap
  raised to fit, e.g. 480 s; builder's call on the exact cap.)
- **Score:** each drop pays 10 coins as it's delivered; at the end, stars and the time bonus use the
  same rule as Classic (`scoreRun` on time left / total time and package mood). Running out of time
  ends the run: drops already delivered keep their coins; stars require all drops.
- **Fact card:** if any delivered drop is a featured landmark, show the first one.

### 4.4 Combo chain
- **Card:** "Combo chain — orders keep coming. Each one on time raises your multiplier."
- **Flow:** an order = pickup + dropoff, like Classic. On delivery, the **next order appears
  immediately**: pickup a reachable shop/food/market **150–400 m** from where you are, dropoff
  ≥ 300 m from that pickup.
- **Clock:** per order. Each order's timer = `(d_to_pickup + d_pickup_to_drop)/4 + 20` s, clamped
  to 40–240 s. A new order's timer starts fresh. Missing a timer **ends the chain** — the natural end,
  not a failure, as long as ≥ 1 order was delivered.
- **Multiplier:** order *n* in the chain pays ×*n* (×1, ×2, ×3 …), capped at ×10.
- **Score:** each delivery pays `10 × multiplier + ceil(seconds left on that order)` coins.
  Stars by chain length: 1★ ≥ 1, 2★ ≥ 4, 3★ ≥ 8 deliveries.
- **Package mood:** resets to 100 for each order; a delivery with mood ≥ 70 earns +50% on that order's
  coins ("happy customer"). Bumps and chaos lower mood as today.
- **Best chain** per city/place is saved; the results screen shows it and "New best!" when beaten.

### 4.5 Quest picker
- After choosing a city (built-in or Anywhere/recent place), a screen with cards:
  **Classic**, **Batch run**, **Combo chain**, **Surprise me** (picks one at random each run).
  Each card: title + one-line blurb. Combo's card shows the best chain for that city if any.
- The choice is remembered in **settings** (`dibo.settings`, alongside the view mode; New game
  doesn't reset it). **Next run** replays the same choice; **Continue** on the menu goes straight
  into a run with the remembered choice; the results screen gets a way back to the picker
  (e.g. a "Change quest" link next to Menu).
- The picker must work on a phone (tap) and desktop (click; Enter = last choice).

### 4.6 HUD and map
- **Several targets:** each active stop gets a map marker and an arrow orbiting the scooter, with a
  **number** (batch) and distance; up to 4 arrows. Colours: pickup green, dropoffs pink as today.
- **Batch:** a compact checklist under the timer ("3 drops: ✓ Café Giảng · ◻ Bạch Mã Temple · ◻ …").
- **Combo:** a multiplier badge ("×3") and chain count next to the timer; the timer shows the
  current order's time.
- Follow view (heading-up) must keep working: arrows rotate with the camera as they do now.

### 4.7 Results
Per-quest summary lines from `result()`: Classic as today; Batch "2/3 delivered"; Combo
"Chain 6 · best 9 · New best!". Coins, stars, explored % and fact card as today.

### 4.8 Saves
- `settings.quest`: last picked quest kind (`'classic' | 'batch' | 'combo' | 'surprise'`), default `classic`.
- `save.bestChain?: Record<cityId, number>`.
- Old saves and settings without these fields must load (same validation style as today).

## 5. Constraints
- TypeScript strict, Phaser 3, Vite, Vitest; test-first for game logic, as so far.
- Game logic stays independent of Phaser (pure modules in `src/game/`), as today.
- English UI strings live in `src/strings.ts`.
- Must work on phones (touch joystick, small screens) and desktop.
- Keep run start fast (today ~1 ms after the first run in a city); quests must not add noticeable
  start-up time.

## 6. Left to the builder
Settled by the builder, within the rules above: Batch's coin total (10 per drop, plus the
Classic-style score only when all drops are delivered); a Batch-specific time function, so
Classic's `timeLimitFor` cap is untouched; a Combo run counting as one run for level progress;
results-screen titles for partial batches and chain ends; fact cards in Combo (same 25% featured
rule per dropoff); whether quest state keeps the random generator's state.
Also: file layout, names, exact visuals of checklist/badges/picker cards, colours, how numbered arrows are
drawn, tuning constants not fixed above (with the stated defaults as the starting point), and how
tests are reorganised.

## 7. Multiplayer (later milestone — decisions so far, not built now)
- A player **creates a game**; the game gives a short **game id** and an **invite link**; friends join
  with either.
- **Modes:** free-for-all (best individual score) and **two teams** (team score). **War mode** later
  (direct interference).
- **Contested orders:** orders appear for everyone; the first to reach a pickup claims it. The
  **host's game is the referee** that decides claims and scores.
- **Match:** a timed round (proposal: ~5 min) in one city chosen by the host (Anywhere places
  included); **2–8 players**; a results screen ranks players/teams.
- **Networking approach** (peer-to-peer with a hosted matchmaking/signalling service vs. a small
  server) is to be decided in its own design session.
- Implication for milestone 2: the quest-system shape rules in §4.1.

## 8. Quest catalogue (later milestones)
Delivery variants: street-name delivery (no arrow, find the street), lost tourist (vague hints,
warmer/colder), ice cream (melts with time), soup (spills on sharp turns/bumps), landmark tour
(collect fact cards), street sweep (coins on fogged streets), team order board, big catering order
(3 teammates each bring a part).
Beyond food: taxi rider, moving day (wide, slow sofa), street vendor, lost pet, duckling escort,
photo hunt, where-is-it riddles, fog blitz, checkpoint race (with ghost), parking pro, paint the
town (teams; seed of war mode), capture the flag (teams).
