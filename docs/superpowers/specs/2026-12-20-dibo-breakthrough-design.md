# Breakthrough — short design

**Status:** approved 2026-12-20. The user chose to mix the built-in cities with the world places, and asked for more vehicles; the 7 vehicles below are the builder's call, stated to the user before building.

## The mode

- **A stage:** you start near one edge of the city, and a flag sits about 0.65 of the map's longer side away, near the opposite edge. Reaching the flag (within 15 m) clears the stage.
- **In the way:** road shooters (from the shooters feature), monsters on the roads, and items to pick up.
- **Shooting:** you shoot with the action button. It fires automatically while held, like the tank.
- **Clock:** no time limit. A clock shows how long the stage has taken.
- **Losing:** at 0 hearts the run is over.
- **Carrying over:** hearts, gun level, engine level, shield and zaps carry over to the next stage.

## Vehicles (picked at the start of a run)

| id | speed × | grip × | hearts | gun power | fire cooldown × | special |
|---|---|---|---|---|---|---|
| scooter | 1.25 | 1.15 | 3 | 1 | 0.8 | — |
| sports | 1.45 | 1.2 | 2 | 1 | 0.8 | — |
| taxi | 1.0 | 1.0 | 5 | 1 | 1 | — |
| ambulance | 0.95 | 1.0 | 4 | 1 | 1 | +1 heart every 25 s, up to the starting hearts |
| icecream | 0.9 | 1.0 | 5 | 1 | 1 | freeze shots: a hit monster moves at half speed for 3 s; a hit shooter stops firing for 2 s |
| truck | 0.95 | 0.95 | 6 | 1 | 1 | drives over monsters of tier ≤ 2 at more than 4 m/s without being hurt |
| tank | 0.7 | 0.9 | 8 | 2 | 1.6 | drives over monsters of tier 1 at more than 4 m/s without being hurt |

## Shooting

- **Each blob** does `power` damage, at 40 m/s with a 60 m range. Blob count and cooldown follow the existing blaster levels (`SHOTS_AT`, `cooldownFor`), multiplied by the vehicle's fire-cooldown factor.
- **Hit radius:** 3.2 m × monster size, or 3 m for a shooter.
- **Shooter health:** turret 3, catapult 4, spinner 4, sniper 2, zapper 3.
- **When something is destroyed:** zaps +1. A destroyed shooter or a monster of tier ≥ 2 leaves an item where it died, 40% of the time.

## Monsters

- **Stats:** they use the Monster mayhem stats (hp, speed, size, tier).
- **Placement:** stage s places 6 + 3s monsters (at most 30) on road points along the route, at least 60 m from the start.
- **Kinds:**
  - stage 1: slime, bat;
  - stage 2: adds ghost and frog;
  - stage 3: adds zombie and spider;
  - stage 4 and later: adds brute.
- **Behaviour:** a monster wakes when you come within 45 m, then chases you along the roads at 1.3× its speed. Bats fly straight at you.
- **Touching one:** it costs 1 heart (the shield takes it first), and the monster poofs, unless your vehicle drives over it.

## Shooters

- **How many:** min(16, 3 + 2s), with the kinds from `kindsForLevel(s + 1)`.
- **Where:** beside the roads within 120 m of points along the route, at least 60 m from the start.
- **Breakthrough differences:** they can be destroyed, they keep the 3 s grace period at the start, and a hit costs a heart (the shield takes it first) instead of time.

## Items

- **How many:** 6 + s items on road points along the route, plus the ones destroyed enemies drop.
- **Kinds:**
  - ❤️ repair: +1 heart, up to the starting hearts + 2;
  - ⚡ blaster: +1 gun level, up to 4;
  - 🚀 engine: +10% speed, up to +40%;
  - 🛡 shield: +2 hits it absorbs, up to 4.
- **Pickup:** within 5 m.

## Run flow and saving

- **Menu card:** 🚩 Breakthrough. It reads "Continue: stage N" while a run is saved; otherwise it opens the vehicle picker.
- **Saving:** `save.breakthrough = { vehicle, stage, hearts, weapon, engine, shield, zaps, visited, next }`.
  - `next` is either a built-in city (`{ city: id }`) or a world place (`{ place }`).
  - The next city is picked 50/50 from the built-in cities and the world places not yet visited. When either list runs out, the other is used; when both run out, the visited list is cleared.
- **Clearing a stage:** the result screen says "Stage N cleared! Next: X" and counts down 5 s before flying on by itself.
- **Game over:** the best run (most stages, then most zaps) is saved in `save.breakthroughBest`, the saved run is cleared, and the button offers a new run, which opens the vehicle picker.
- **No extras:** no weather or chaos in this mode. The unexplored haze works as usual.
