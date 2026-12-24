# Dibo: round 2 enemies

Status: approved 2026-12-24

## Intent

The user asked for more enemy types and picked these four for round 2, after the variety, giants and bosses. Each one
should make you do something today's enemies don't.

## Goals

- Four enemies you can tell apart at a glance, each with its own answer.
- No unfair hits: every attack shows for at least 0.8 s before it hurts.

## Non-goals and anti-goals

- Deliveries and matches with friends don't change.
- No enemy that needs a certain skill, or that can block every way through a street.
- No waiting around: nothing may stay out of reach for long.

## Approaches

1. All four at once: one big change, hard to tell what made the game harder.
2. One at a time, each live before the next (chosen): slower, but each gets its own trial. Order: Helicopter, Minelayer, Mole, Swamp witch.
3. Rework existing enemies instead: cheaper, but the user asked for new types.

## The four

**Helicopter (machine, 4 health).** Flies over buildings at 14 m/s and swings round in front of you, about 30 m away. Every 5 s it marks a
red strip on the ground through you, 30 m long and 4 m wide, for 1 s, then flies along it firing. The strip doesn't follow you,
and always crosses your way (never along it), so driving on gets you out even between houses. After a run it hovers for 1.5 s, the best time to shoot. At most 1 near you.

**Minelayer (machine, 3 health).** A small truck that drives the streets ahead of you at 12 m/s and drops a mine every 3 s. A mine
blinks for 1 s before it's live, sits to one side of the street so there's a way past, and goes after 20 s. Never within
15 m of you; at most 8 at once. Shoot a mine and its blast (5 m) hurts monsters but not you; an EMP clears the mines it reaches. At most 1 near you.

**Mole (monster, 3 health).** Travels under the ground, even under buildings, as a moving mound that shots can't hurt. Near you it
stops, the ground shakes in a 3 m ring for 1.5 s (0.9 s was too short to drive clear from a standing start), and it bursts out. Then it sits dazed for 2.5 s, when you can hit it, and digs
in again. It only comes up on open ground. At most 2 near you.

**Swamp witch (monster, 3 health).** The "Witch doctor" from the list, drawn as a frog-like witch with a bubbling pot. Keeps about 30 m
away and never attacks. In the castle game it waits behind the others and comes to the wall only when it's the last one left. When a monster is popped within 25 m of it, it brews for 2 s, with a green line to the spot, and the
monster comes back with 1 health. Any hit stops the brew. A monster comes back once at most, and gives no item, coins or
kill the second time. Never the King, a Splitter or its small ones, a Boom bug or a golden monster. At most 1 near you.

## Skills and weapons

| | Helicopter | Minelayer | Mole | Swamp witch |
|---|---|---|---|---|
| Gun, missiles | yes | yes, and its mines | while it's up | yes |
| Bombs, dash, driving over it | no: it's in the air | yes | while it's up | yes |
| Deflect | sends the shots back | a mine does nothing to you | throws it back | – |
| EMP | stops it | stops it | brings it up, dazed | stops the brew |
| Decoy | draws the strip | – | draws it | – |

Driving over follows today's rule: only with a vehicle heavy enough.

## When they come

| | Helicopter | Minelayer | Mole | Swamp witch |
|---|---|---|---|---|
| Survival | 2:30 | 1:30 | 2:15 | 3:30 |
| Breakthrough | stage 4 | stage 5 | stage 4 | stage 5 |
| Defend the castle | – | – | wave 3 | wave 4 |

In the castle game the Mole heads for the wall, but comes up for 2.5 s every 8 s on the way, and always once before it reaches the wall.
The number of enemies on screen doesn't go up: the new ones take places in today's mix. Each has a first-meeting tip, three looks and a radar dot.

## Checks

- Fingerprint tests for deliveries and matches must keep passing.
- Tests for every warning time, that the slowest vehicle can leave the strip and the ring, that a mine always leaves a way past, that
  the Mole always comes up, and that nothing comes back twice.
- The automatic driver before and after each one, frame time within 10%, and a look at each in the browser.

## Left to the builder

Art, colours, sounds, tip wording, and small changes to the numbers after a trial.
