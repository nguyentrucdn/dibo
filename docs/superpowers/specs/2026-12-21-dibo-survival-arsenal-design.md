# Survival arsenal — design

## Intent

Survival becomes a fight you grow into: you start on a scooter and pick up what you need, from destroyed
enemies and from the streets, to fight back. That means better guns, bombs and missiles, short power boosts, and
bigger vehicles up to a main battle tank. Today Survival is dodge-only and nothing can be destroyed. This
change gives a long run, especially on the endless map, a sense of getting stronger.

## Goals

- **Shoot back.** The road shooters in Survival have health and can be destroyed (Breakthrough's `SHOOTER_HP`).
  Destroyed shooters give coins and sometimes drop an item.
- **The vehicle ladder: scooter → car → IFV → MBT.** A 🔧 upgrade crate moves you up one step and refills your
  hearts. When you lose your last heart in a car or bigger, you drop back one step with full hearts instead of
  the run ending. The run ends only when you lose your last heart on the scooter.

  | Tier | Hearts | Speed × | Gun power | Fire rate × | Other |
  |---|---|---|---|---|---|
  | Scooter | 3 | 1.25 | 1 | 0.8 | — |
  | Car | 4 | 1.15 | 1 | 1 | — |
  | IFV | 6 | 0.9 | 2 | 0.7 (autocannon) | — |
  | MBT | 9 | 0.7 | 3 | 1.4 (big cannon) | drives over small enemies (`crushTier` 1) |

- **Two buttons.**
  - FIRE is the main gun, with unlimited ammo. Gun level 1–4 uses Breakthrough's spread and cooldowns
    (`SHOTS_AT`, `cooldownFor`).
  - SPECIAL fires the limited-ammo special that is loaded, and shows it, for example `🚀×3`.
    - Missile 🚀: homes in on the nearest enemy within 80 m, and deals 6 damage in a 6 m blast.
    - Bomb 💣: dropped behind you. It blows up after 1.5 s or when an enemy touches it, dealing 8 damage in
      a 12 m blast.
  - When you hold both kinds, SPECIAL fires missiles first. A long press (0.4 s) switches between them.
- **Items:**
  - permanent ones:
    - ❤ repair: +1 heart, up to the tier's maximum;
    - ⬆ weapon: gun level +1, up to 4;
    - 🚀 missiles ×3 and 💣 bombs ×3: ammo up to 9 each;
    - 🔧 upgrade: next vehicle;
  - 10-second boosts:
    - 🛡 armour: no damage;
    - ⚡ speed: ×1.4;
    - 🔥 weapon boost: twice the fire rate.

    Picking up the same boost again restarts its timer at 10 s; the timers don't add up.
- **Where items come from:**
  - Destroyed shooters drop one 40% of the time, with weights: repair 25, weapon 20, missiles 15, bombs 15,
    armour 10, speed 8, weapon boost 7.
  - About every 20 s, an item is placed on a street 80–200 m from you, with the same weights.
  - 🔧 crates never drop. One is placed 100–200 m away, with a radar/arrow pointer, after 75 s of the run at the
    current tier (scooter → car at 75 s, then another 75 s per step). Only one is out at a time. None appear
    on the MBT.
- **Enemies keep the pressure on.** Today's time-based unlocks of shooter kinds and spawns stay the same. On
  top of that, each tier above scooter adds +3 to the shooter cap (`MAX_SHOOTERS`) and +1 hp to new shooters,
  so the MBT isn't a walkover.
- **HUD:**
  - the hearts, which now hold up to 9;
  - the vehicle name;
  - the timer, as today;
  - a chip with a countdown for each active boost (`🛡 7s`);
  - the SPECIAL button with its ammo.
- **Score:** as today, your time is the result and the stars. Coins = today's time coins + 2 per shooter
  destroyed. Best-time records stay the same.

## Non-goals

- Breakthrough, Battle, deliveries and matches are unchanged. Breakthrough keeps its own items and vehicle choice.
- No monsters in Survival; it stays road shooters.
- Nothing carries over between Survival runs: each starts on the scooter.

## Anti-goals

- Breakthrough's behaviour must not change: its tests must still pass untouched.
- A phone screen must stay readable: no more than two action buttons, and boost chips that don't cover the road.
- The MBT must not make the run endless and trivial: enemies scale with your tier.

## Approaches

- **A. Reuse Breakthrough's combat engine — picked.**
  - Survival's quest gets a combat state that reuses Breakthrough's pieces: goo shots flying in 1 m steps,
    shooter hits and destruction, item pickup, and the drawing and sound of shots, items and blasts.
  - The new parts live in their own module (`src/game/arsenal.ts`): the vehicle ladder and drop-back, the
    specials, the boosts and the item spawning.
  - Breakthrough keeps calling its own step unchanged.
- B. A standalone Survival combat module. It's isolated, but it duplicates shooting, hits, items and their drawing.
- C. Turn Survival into an endless Breakthrough stage. It brings stage, flag and monster code that doesn't
  belong, and Breakthrough's balance would bend to fit.

## Decided

- Survival only. Built on top of the endless-map branch, so the two ship together after the paused
  browser check.
- The ladder vehicles are new ids in their own table (`SURVIVAL_TIERS`), not added to Breakthrough's
  `VEHICLES` list.
- The art:
  - the car uses the existing sports car SVG;
  - the MBT uses the existing tank (hull, turret and barrel);
  - the IFV gets a new SVG in the same style: a long six-wheeled armoured body with a small turret.
- Missiles: a small orange rocket with a smoke trail. Bombs: a dark round bomb with a blinking fuse. Both
  blasts reuse the existing boom effect, scaled to the blast radius.
- Upgrading and dropping back each get a flash, a sound and a banner: "IFV!", or "Lost the IFV — back to a car".
- While the SPECIAL button is empty, it shows dimmed.

## Left to the builder

- How Breakthrough's shot, hit and pickup code is shared without changing what Breakthrough does. For
  example, small exported helpers that take the numbers as parameters.
- The icons and art for the items on the road. Each must be readable at a glance, with an emoji-like
  symbol on a coloured disc.
- The exact place for the boost chips and the SPECIAL button, within the existing HUD layout.
