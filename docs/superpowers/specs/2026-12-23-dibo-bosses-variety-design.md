# Dibo: variety, giants and bosses

Status: approved 2026-12-23. Health was raised after a trial (see Armour)

## Intent

The user asked what enemies look like today, saw three gaps (every enemy of a kind looks the same, only one boss, few
flying enemies) and asked to fill them before round 2. For the bosses they chose all three options: a different boss
for each mode, the Airship in both modes, and giant versions of today's machines.

## Goals

- Fights look less repetitive, without new rules to learn.
- Breakthrough and Survival build up to something: giants on the way, big bosses as the peak.
- A boss is a fair fight for any vehicle and any gun level.

## Non-goals and anti-goals

- Deliveries and matches with friends don't change. Defend the castle gets the looks and golden monsters only; the King stays its boss.
- No unfair hits: every new attack shows for at least 0.8 s before it hurts.
- No boss that needs a certain skill, or that you can't reach.
- Never two bosses or giants at once.

## Approaches

1. Two different bosses. 2. One Airship for both modes. 3. Giant versions of today's machines. The user picked all
three, so they share one boss module (health, phases, health bar, reward) and each adds only its own attacks.

## Part 1: variety (solo fights)

- **Monsters:** three colours per kind, and sizes from 92% to 108% as drawn. Hits still use the normal size.
- **Machines:** three paint schemes: forest, desert, night. Red warnings and health dots stay the same.
- **Golden monsters:** about 1 in 25 (never the King, a Splitter's small ones, or a Boom bug). Same health and moves, gold and
  sparkling, always drops an item: a blaster power-up in the castle, a random item elsewhere.
- Looks come from the enemy's number, so nothing random in the rules changes.

## Part 2: giants

An Autocannon, Mortar, Drone or Railgun at 1.8 times the size with 20 times the health, and a stronger attack with today's warning, or one of its own where today's has none:

| Giant | Attack |
|---|---|
| Autocannon | five bullets in a fan, after a 0.8 s red cone |
| Mortar | three shells: on you, and to either side |
| Drone | two spirals turning opposite ways, after a 0.8 s cyan glow |
| Railgun | two shots, 0.8 s apart, each with its red line |

- They stand by the road like the ordinary ones. A Shield tower doesn't protect them.
- Reward: 10 coins and 2 items.

## Part 3: bosses

Both have a name and health bar at the top of the screen, and three phases (above 2/3 health, above 1/3, the rest). A phase change
clears the boss's shots, gives you 1.5 s of calm and leaves a repair on the street by you. The first meeting shows a tip, like the new enemies.

**The Fortress (Breakthrough).** A bunker about 24 m wide, on the road just before the flag. The flag is locked until it falls.
Health 150, plus 30 each later time.
1. Rows of mortar shells, 1.5 s of target rings, always with a gap at least 10 m wide.
2. A lightning beam 45 m long sweeps round at a speed any vehicle can stay ahead of. It shows for 1.2 s before it burns.
3. The armour opens: double damage to it, while it sends out a Rammer every 8 s (at most 2 at once).

**The Airship (Survival and Breakthrough).** Flies over buildings at 8 m/s and keeps about 20 m from you. Health 200, plus 40 each later time.
1. Lines of five bombs, always across your way so driving on or braking gets you out, with shadows for 1.5 s first.
2. Lands 2 Drones near you, at most 4 at once, and keeps bombing more slowly.
3. On fire, lower and faster (11 m/s), with lines of seven bombs. At none it crashes, slowly, away from you.

| | Fortress | Airship |
|---|---|---|
| Gun, missiles | yes | yes |
| Bombs, dash | yes | no: it's in the air |
| Deflect | sends shots back, 3 damage each | sends bombs back up, 3 damage each |
| EMP | stops it for 1 s | stops it for 1 s |
| Decoy | draws the shells | draws the bombs |

**Armour.** In a trial a strong gun destroyed a boss in 2 to 6 seconds. So for giants and bosses, only the first 8 damage a second counts
in full and the rest a quarter; a fight then lasts about 10 to 30 seconds or more whatever your gun.

Reward: 40 coins, 4 items and a big explosion. In Survival one item is always a vehicle upgrade (a repair on the MBT).

## When they come

| | Giant | Fortress | Airship |
|---|---|---|---|
| Breakthrough | stages 2, 4, 7, 10… | stages 3, 6, 9… | stages 5, 8, 11…: comes at about half way; you can beat it or outrun it to the flag |
| Survival | after 1:30, then 1:30 after each Airship falls | – | after 3:00, then 3 minutes after each one falls |

- In Survival, while a boss or giant is alive, new machines and monsters come half as often.
- The radar shows them as bigger dots, and an arrow points to an Airship or giant off screen.

## Order of work

Each part is planned, built and put live (after asking) on its own: variety, then giants, then bosses. Then round 2, starting with
the Helicopter.

## Checks

- Fingerprint tests already prove deliveries and matches are the same; they must keep passing.
- Tests for every attack's warning time, the Fortress's gap, the beam's speed against the slowest vehicle, and reachability.
- The simple automatic driver compares difficulty before and after. All numbers live in one table.
- Frame time within 10% of the live version, with a boss and a full crowd on screen.

## Left to the builder

Exact art, colours, sounds and tip wording; the slightly different numbers that testing suggests.
