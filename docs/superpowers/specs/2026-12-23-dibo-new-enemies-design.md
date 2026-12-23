# Dibo: new enemies, round 1

Status: approved 2026-12-23; monsters in Survival added the same day at the user's request

## Intent

The user asked for more enemy types and picked ten, built in two rounds so they can play and give feedback in between.
Today no machine moves, and most monsters just walk at you. Each new enemy asks for a different answer, and they get
more interesting together.

## Goals

- Six new enemies. Machines: Rammer, Rocket truck, Shield tower. Monsters: Splitter, Boom bug, Beetle.
- Frogs jump and spiders shoot webs in Breakthrough, as they already do in Defend the castle.
- Monsters join Survival, which only has machines today.
- They join gradually, so early runs stay as easy as now.
- A new player understands each one the first time they meet it.

## Non-goals

- Round 2 (Helicopter, Minelayer, Mole, Witch doctor) gets its own design after the user has played round 1.
- No bosses and no elites. The King stays in Defend the castle.
- Deliveries and matches with friends don't change.

## Anti-goals

- No unfair hits: every attack shows before it hurts, for at least 0.8 s.
- No enemy that only one skill can beat.

## Approaches considered

1. **New types with new tricks (picked).** Most variety; needs new art, rules and balancing.
2. **Bosses and elites.** Exciting but rare. A later project.
3. **Better use of today's enemies.** Quick, nothing new. Included in full (the user's addition): Breakthrough's frogs and
   spiders, and monsters in Survival.

## Machines (Breakthrough and Survival)

| | Health | What it does |
|---|---|---|
| 🚙 **Rammer** | 3 | Drives the streets towards you at 11 m/s. Within 40 m it stops and revs for 1 s, with its path painted on the road, then charges 45 m in a straight line at 32 m/s. A hit costs a heart. Afterwards, or when it hits a wall, it stalls for 2 s. |
| 🚀 **Rocket truck** | 4 | Parked by the road, range 70 m. Every 6 s it fires a rocket that follows you at 15 m/s for up to 6 s, turning slowly. One shot destroys the rocket. |
| 🛡️ **Shield tower** | 5 | Doesn't attack. Every other machine within 25 m can't be damaged while it stands. You see the bubble, and a line to each machine it protects. |

- Your gun, missiles, bombs, bounced shots and dash all do nothing to a shielded machine; they flash blue instead.
- Two towers don't protect each other, so there's always a way in.
- At most 2 Rammers and 1 Shield tower are near you at once.

## Monsters (all three fight modes)

| | Health | Speed | Blaster level needed | What it does |
|---|---|---|---|---|
| 🟢 **Splitter** | 2 | 2.4 m/s | 1 | Bursts into three small ones (1 health, 4 m/s). They can't hurt you for the first 0.6 s. |
| 💣 **Boom bug** | 2 | 3.5 m/s | 2 | Within 15 m of you it lights its fuse: 2.5 s, blinking faster. It blows up when the fuse ends, when it touches you, or when you pop it. The blast reaches 6 m, does 3 damage to monsters whatever your blaster level, and costs you a heart. |
| 🪲 **Beetle** | 4 | 2 m/s | 2 | Shots at its front (120° wide) bounce off. It turns slowly to face you. |

- Blaster levels matter only in Defend the castle, as today.
- In the castle game a Boom bug that reaches the wall breaks in like any other monster.
- A Splitter's small ones must be popped too before the wave is cleared.

## Against your moves

| | Dash | Deflect | EMP | Decoy |
|---|---|---|---|---|
| Rammer | 2 damage, its charge misses | stops the charge; it stalls | freezes | charges the decoy |
| Rocket | passes through you | sends it back | vanishes | follows the decoy |
| Shield tower | 2 damage | – | shield off for 3 s | – |
| Splitter, small ones | as other monsters | thrown | freezes | chase it |
| Boom bug | pops it; the blast can't hurt you | thrown, fuse still burning | fuse stops for 3 s | runs at it and blows up |
| Beetle | hurts it from any side | thrown | freezes, so you can drive round it | chases it |

## Frogs and spiders in Breakthrough

Same numbers as in the castle game. A frog jumps up to 25 m every 3 s, with a shadow where it will land. A spider
shoots a web up to 30 m every 6 s; it holds you for 1.5 s, and a dash frees you.

## Monsters in Survival

- The first comes after 45 s, then one every 8 s, with at most 6 at once (8 in an IFV or MBT). They're on top of the
  machines, whose number doesn't change.
- They appear on a street 80–140 m away and come for you along the streets, with the same tricks as in Breakthrough.
  Ones left over 250 m behind move up ahead, as machines do.
- Touching one costs a heart and pops it. The MBT drives over the small ones (slime, bat, ghost, Splitter and its small
  ones).
- Your gun, missiles and bombs all hurt them. Missiles go for the nearest enemy of either kind.
- Pops count as kills (2 coins each). Tougher ones drop an item as often as machines do.

| Slime, bat | Frog, ghost | Splitter | Zombie, spider | Boom bug | Beetle | Brute |
|---|---|---|---|---|---|---|
| 45 s | 90 s | 120 s | 150 s | 180 s | 240 s | 300 s |

## When they appear

| | Defend the castle | Breakthrough | Survival |
|---|---|---|---|
| Splitter | wave 2 | stage 2 | after 120 s |
| Boom bug | wave 3 | stage 3 | after 180 s |
| Beetle | wave 3 | stage 4 | after 240 s |
| Rammer | – | stage 2 | after 60 s |
| Rocket truck | – | stage 3 | after 120 s |
| Shield tower | – | stage 4 | after 180 s |

In Defend the castle and Breakthrough the number of enemies stays the same: new ones take some of the places of today's.

## Meeting one for the first time

The first time an enemy comes into view, a banner shows its name and one tip, for example "🛡️ Shield tower: destroy it
first!". Each shows once ever, is remembered on the device, and never pauses the game.

## Look and sound

- Machines match the war machines: an armoured buggy with a spiked bumper, a truck with a launcher that turns, a tower
  with a glowing coil.
- Monsters stay cartoon: a wobbly green blob with three faces inside, a round red bug with a fuse, a shiny blue beetle.
- They use the new arrivals, bursts, explosions and damage numbers. A Boom bug's blast is a small explosion.
- New sounds: revving, a rocket's hiss, a shield hum and a "clonk" off the beetle. Made in the browser like the others.

## Balance

Hits still cost one heart. Breakthrough gets harder from about stage 3. Survival gets harder from 45 s on, more than
the skills made it easier, so old records will be hard to beat. All numbers live in one table; tune after the user has played.

## Left to the builder

- Deliveries and Breakthrough share one list of machine kinds today, and castle waves are shared with matches. Both
  need separating, with tests that deliveries and matches never see a new enemy.
- Rules are plain data with pure steps and unit tests, one module per new behaviour. No network message changes.
- The radar shows new enemies like today's. Rockets appear as small dots.
- Exact art, colours and tip wording.
