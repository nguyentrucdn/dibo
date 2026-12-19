# Scooter art, weather, and Travel the world — short design

**Status:** 2026-12-19. The user asked for these and said "just go ahead". Every choice below is the builder's call.

## What was asked

1. A more beautiful vehicle.
2. More game levels.
3. A travel mode that moves to the next city on its own when you finish the current one. The city can be anywhere.
4. More kinds of weather that affect the vehicle and the game.

## 1. Scooter art

- **The change:** the delivery scooter, today an orange rounded box drawn with Graphics, becomes a cartoon SVG in the taxi's style.
  - It is drawn top-down, facing +x, in a 128×128 canvas at the tank's 20 px per vehicle unit.
  - It shows an orange scooter with a rider in a helmet and a delivery box on the back.
- **Where it's used:** the player's own vehicle and the race ghost.

## 2. Weather (solo runs only)

Each solo run gets one weather, picked from the run's seed. Harder play brings worse weather:
- In travel mode, harder means a higher level, or more cities done.
- Elsewhere, it means the player's level.

Races are always sunny, so ghost times stay fair. Matches with friends have no weather.

| Weather | Driving | Game | Coins |
|---|---|---|---|
| ☀️ Sunny | none | none | ×1 |
| 🌧 Rain | grip ×0.7 | none | ×1.2 |
| ⛈ Storm | grip ×0.65, plus a side gust every 5–9 s that shoves the heading ±0.35 rad and wobbles the vehicle | lightning flashes | ×1.4 |
| 🌫 Fog | none | the screen is misted over beyond about 45 m around you | ×1.2 |
| ❄️ Snow | speed ×0.8, grip ×0.55 | none | ×1.3 |
| 🔥 Heatwave | none | the food spoils: package mood −0.5 per second | ×1.2 |

- **HUD:** a weather chip shows next to the clock.
- **Result screen:** a line names the weather bonus.
- **Screen effects:** each weather has a screen-space overlay drawn in the HUD scene: rain streaks, snowflakes, a mist with a clear hole around the vehicle, a warm tint for heat, and flashes for the storm.
- **Picking weather:** severity s is 0 or more. Sunny is weighted max(1, 4 − s). Rain, fog and heat are weighted 1 each. Storm and snow are weighted min(2, s × 0.5) each.

## 3. Travel the world (the levels and the auto-move)

- **Menu card: ✈️ Travel the world.** Its subtitle is either "Beat 5 levels in a city, then fly to the next" or "Continue: Kyoto · Level 2/5".
- **Levels:** each city has 5 levels, in this order:

  | Level | Quest |
  |---|---|
  | 1 | Classic delivery |
  | 2 | Batch |
  | 3 | Taxi! |
  | 4 | Runaway pup |
  | 5 | Monster mayhem |

  Winning a level unlocks the next one. Losing replays the same level.
- **Difficulty:** quests run at `env.level = 1 + citiesDone + (level − 1) / 2` (rounded down). Weather severity is `citiesDone + level − 1`.
- **Cities:** they come from a bundled list of about 40 walkable town centres around the world (name, lat, lon). Each is loaded like an Anywhere place.
  - Each next city is picked at random from places not visited yet. Once all have been visited, the visited list resets.
  - If a place fails to download or isn't playable, the next one is tried on its own, up to 4 times.
- **Finishing a city:** beating level 5 counts the city as done.
  - The result screen says "<City> complete! Next stop: <Next>".
  - Its button reads "✈️ Fly to <Next>", and after a 5 s countdown it flies there by itself.
  - A "Flying to…" screen loads the next city and starts level 1.
- **Save data:** progress is kept as `save.travel = { place, level, cities, visited }`. Starting a trip when none exists picks a random first city. New game wipes the trip too.
- **Not included:** the quest picker and Surprise me don't apply in travel mode, and the result screen's "Change quest" link is hidden there.
