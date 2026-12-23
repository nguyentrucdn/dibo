# Dibo: fancier fights

Status: approved 2026-12-23

## Intent

The user asked to make the game "fancy" with more visual effects, fight modes first, and named fire, explosions and
gunshots. Shooters already have good effects. Your own shots, the monsters, the big moments and your vehicle don't.

## Goals

- Gunshots, explosions and fire that look powerful, and different for each weapon.
- Every hit and kill shows what you hit and how hard.
- The King, a new wave, a cleared wave and an upgrade each feel like an event.
- Applies to Defend the castle, Breakthrough and Survival. Matches with friends get what is marked below.

## Non-goals

- No rule changes: damage, speeds, ranges, timings and enemy numbers stay the same.
- Deliveries, races, menus and the city itself come later. So do night fights.
- No new sounds beyond a slam for the King; existing sounds are reused.

## Anti-goals

- Never hide a warning (landing marker, laser sight, beam band) or a shot coming at you.
- Fire is only for show. It must not look like something that hurts: small flames, on wrecks only.
- No blood or gore. Monsters burst into goo, dust or sparkles.
- No stutter on a phone. No fast full-screen flashing.

## Approaches considered

1. **Punchier hits:** constant payoff, but big moments stay plain.
2. **Big moments:** dramatic, but only a few times per run.
3. **Night fights:** glow looks best in the dark, but every warning needs re-checking. A good next project.

Picked: 1 and 2 together, with fire, explosions and gunshots at the centre (the user's addition).

## Gunshots

- **Muzzle flash:** a star-shaped flash on the barrel for a split second, with a flick of light on the ground and a
  puff of smoke. It grows with your gun level.
- **Gun levels look different:** level 1 green bolt; 2 longer and brighter; 3 twin bolts with sparks; 4 thick bolts with
  crackling edges.
- **Shell cases:** brass cases hop out sideways and fade in 1 s. Tank, IFV and MBT only.
- **Impacts:** a splash and a scorch dot on buildings (Breakthrough and Survival; in the castle game shots fly over
  roofs), sparks on shooters, goo on monsters.
- **Missiles:** a flame at the tail and a thicker smoke trail.

## Explosions

Three sizes, built from the same parts: white flash, fireball, sparks, smoke, shockwave, scorch mark.

| Size | Used for | Extra |
|---|---|---|
| Small | enemy shell landing, missile | as today, with a brighter core |
| Medium | shooter destroyed | flying wreck pieces that bounce once |
| Huge | bomb, King defeated | double shockwave, a rising smoke column, a ring of dust |

## Fire

- A destroyed shooter leaves a **burning wreck** for 5 s: flickering flames, embers floating up, dark smoke. You can
  drive through it.
- A shooter on its last hit has small flames as well as today's smoke.
- **Your vehicle on its last heart** trails smoke with the odd flame, until you repair or drop back a vehicle.

## Hits and kills

- **Damage numbers** pop up and fade in 0.6 s. Hits on the same target within 0.15 s add up into one number.
- **Monsters** squash when hit and burst in their own colour: slime and frog green goo, ghost pale wisps, bat purple
  puff, zombie and spider dust, brute rocks, King a big golden burst.
- **Streaks:** kills within 2 s of each other show ×2, ×3 … above your vehicle, growing and warming in colour. It's only
  for show: no extra points.
- **Freeze:** a 0.06 s pause when a brute or a shooter is destroyed or a bomb goes off, at most once every 1.5 s.

## Big moments

- **Arrivals:** monsters climb out of a swirling portal for 0.5 s. Shooters drop in with a thump of dust. This is drawn
  on top of enemies that are already active, so timings don't change. In Breakthrough, only ones that come into view.
- **The King:** falls from the sky with a shadow growing on the ground, then a slam: shockwave, road crack, big shake,
  and a "King Slime!" banner.
- **New wave:** the banner slams in with a spark burst. **Last kill of a wave:** 0.6 s of slow motion at 30% speed.
- **Castle:** when a monster is within 25 m of the wall, torches flare and dust falls from the towers. If it breaks in,
  the nearest tower goes up in a huge explosion before the results screen.
- **Upgrade (Survival):** a beam of light and rising sparkles while the vehicle changes. Losing one: parts fly off.

## Your vehicle

A soft shadow under it, dust when you drive off the road, tyre or track marks on sharp turns and dashes (fading in 4 s),
and sparks when you hit a wall.

## Who gets what

| | Solo fights | Matches with friends |
|---|---|---|
| Gunshots, explosions, bursts, arrivals, vehicle effects | yes | yes, where the match has them |
| Damage numbers | yes | no (guests only see snapshots) |
| Streaks | yes | no |
| Freeze and slow motion | yes | no: everyone must stay in step |

Slow motion also slows the clock, so it costs no time. The stick and buttons keep working during it.

## Keeping it smooth and comfortable

- Every effect has a cap, and the oldest goes first: 6 fires, 12 numbers, 40 marks, 30 shell cases.
- If the game runs under 40 frames a second for 2 s, it switches to **light effects** for that run: half the
  particles, no shell cases, no embers.
- If the device asks for reduced motion, there is no shake, freeze or slow motion.
- Enemy warnings and enemy shots are always drawn above smoke, fire and numbers.

## Left to the builder

- The game rules only report what happened (new entries in the existing effects list) or are compared frame to frame, as
  today. No rule reads an effect, and network messages don't change.
- Streaks, freeze and slow motion, number merging, caps and the light switch are small pure functions with unit tests.
- The effects code is split up by kind (gunfire, explosions and fire, monsters, vehicle), since `RunScene.ts` is already
  over 1,200 lines.
- Exact colours and shapes, checked in a browser at phone and desktop sizes.
