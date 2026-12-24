# Sci-fi weapons, planes and vehicles

Status: built. Where: Survival and Destroy the HQ (solo and with friends). Every other mode stays exactly the same.

## Why
The gun gets stronger but always feels like the same gun, and every run climbs the same ladder of rides. New weapons change what you do in a fight; a choice of rides makes runs differ.
Not a goal: making the game easier, or adding keys. It fails if one weapon is always the right answer.

## Approaches
1. **Timed weapon pickups that replace the gun** (chosen): variety in every run, nothing new to press, and easy to balance by time.
2. Weapons you keep and switch between: needs another button on phones, and players settle on one favourite.
3. Unlock weapons with coins between runs: needs a shop, and new players see none of it.

## Part 1: weapons
| | What it does | How you get it |
|---|---|---|
| 🔆 Laser | Steady beam 45 m ahead that goes through every enemy in line; stops at buildings (not while you fly) | Disc, 12 s |
| ⚡ Tesla | Lightning hits the nearest enemy within 25 m in front, then jumps to up to 3 more within 15 m, weaker each jump | Disc, 12 s |
| 🛰️ Drones | Two drones circle you and shoot the nearest enemy by themselves; your own gun still works | Disc, 15 s |
| 🌀 Black hole | Thrown 25 m ahead; pulls enemies and enemy shots within 18 m together for 1.5 s, then explodes | Ammo, 1 per pickup, at most 3 |

- Laser and Tesla replace the gun while they last, are fired with Space, and gain from the gun level and rapid fire. Taking another disc replaces the current one; the same one restarts its time.
- The black hole joins missiles and bombs on X (hold X goes through those you have).
- One weapon disc at a time near you: the first after 25 s, the next 40 s after you take one. In raids each destroyed outpost also leaves one per player.
- Shield towers and the closed HQ dome still protect. Giants, bosses and buildings are hurt but never pulled.
- Weapon discs use their own random numbers, so today's enemies and items come as before.

## Part 2: planes and the UFO
Rides in the air work like today's helicopter: over the roofs, and everything comes after you there.
- ✈️ **Jet** (20 s pickup): the fastest ride. It never stops moving and turns wide; fires forward and drops a small bomb line with each dash.
- 🚀 **Starfighter** (top of the ladder, instead of the Gunship): never stops, twin plasma guns; its dash is a barrel roll that shots pass through.
- 🛸 **UFO** (20 s pickup, rare): hovers and moves any way at once; its beam lifts small enemies below it and throws them.
- The flying disc is now a helicopter, a jet or (1 in 6) a UFO, with its own icon.
- Let go of the keys and a plane flies straight on. At the edge of a raid's field it turns back by itself.

## Part 3: sci-fi ground rides
Same hearts and place on the ladder as the ride they stand in for:

| Step | Today | Sci-fi choice |
|---|---|---|
| 1 | Car | **Hoverbike**: faster, glides over water, mines and webs; 1 heart fewer |
| 2 | IFV | **Mech**: slower; its dash is a jump that slams the ground around it |
| 3 | MBT | **Hover tank**: crosses water and shoots slow, big plasma balls; doesn't drive over enemies |
| 4 | Gunship | **Starfighter** (part 2) |

- Survival: an upgrade is two discs side by side; take one and the other goes.
- Raids: outposts give today's ride as now, and leave a 🔁 disc, a little apart, that each player can use once to swap it for the sci-fi one.
- Losing a hover ride over water: you glide to the nearest street, as when a flight ends.

## With friends
Everyone has their own weapon, time left and ride; friends see your beam, lightning, drones and vehicle. The message version goes up, so older pages are asked to reload. Snapshots stay under the 16 KB limit.

## Checks
- Failing tests first, then every test, the type check and the build.
- The fingerprints of deliveries and today's matches must not change.
- The driver in Survival (median 80 s today) should last longer, but not past about 110 s; no weapon more than 1.5 times as good as the next. Numbers get tuned to that.
- A browser check of each weapon and ride, with frame time measured.

## Left to the builder
Exact damage, recharge, art and sounds.
