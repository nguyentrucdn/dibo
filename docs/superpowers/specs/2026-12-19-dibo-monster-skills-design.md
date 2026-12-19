# Monster mayhem: closer monsters and attacker skills — short design

**Status:** approved 2026-12-19.

## Why

- **Monsters start too far away.** Computer monsters appear 150–300 m from the castle. A slime at 2.5 m/s takes 1–2 minutes to arrive. Attacker players appear 250–400 m out, which is about 30 s of driving after every poof.
- **Attackers can't fight back.** In "Defenders vs attackers", the attackers' only move is squashing a tank by touching it. Their ROAR button does nothing.

## Goals

1. **Closer starts.**
   - Computer monsters appear **80–160 m** from the castle in every mode: solo, co-op and versus.
   - Attacker players start and respawn **120–200 m** from the castle.
2. **One skill per attacker look, on the action button (the old ROAR button).** The skill recharges in **10 s**. A press while the skill is recharging, or while the attacker is poofed, does nothing.

   | Look | Button | Effect |
   |---|---|---|
   | zombie | ROAR | Every tank in play within **25 m** is stunned for **1.5 s**: it can't fire. |
   | brute | CHARGE | For **2.5 s** the brute drives **1.6×** faster, and a squash costs the tank **2 hearts** instead of 1. |
   | ghost | VANISH | For **3 s** goo passes through the ghost, and everyone sees it faded. |
   | slime | GOO | Leaves a goo puddle of radius **8 m** where it stands, lasting **6 s**. Tanks inside it drive at **half speed**. |

   - While the skill recharges, the button shows the seconds left, e.g. "7s".
   - While a skill is active, everyone sees a cue:
     - zombie: a roar ring;
     - brute: a dust ring;
     - ghost: a faded sprite;
     - slime: the puddle itself.
   - A stunned tank shows dizzy stars.

## Non-goals

- Computer monsters get no attacks. Solo and co-op change only in the closer starts.
- Players can't choose their monster look; looks are still handed out in turn.
- No new art assets. The cues are drawn with Graphics, like the other fight effects.

## Approach

**Picked:** the skills live in the plain-data battle simulation (`src/game/battle/battle.ts`), so the host decides them for everyone.
- Speed effects (charge, puddle) are applied by each player's own client, the same way the attacker speed cap already is. The client reads its own player and the puddles from the battle view.
- Snapshots carry the new timers and the puddles. `PROTOCOL_VERSION` goes to 4, so a client on the old version is refused cleanly.

**Not picked:**
- Client-side skills: the host must stay the referee.
- Host-side speed changes: positions come from each player's client, so the host can't slow anyone down.

## Left to the builder

- The exact cue drawing.
- Puddle colour.
- Cap of **8** live puddles (the oldest goes first).

## Added 2026-12-19 (approved): three new monsters

Each new monster uses its skill when the computer drives it, and also when a player does. The 4 older kinds use their skills only when a player drives them.

| Kind | Stats | Computer-driven | Player-driven (10 s recharge) |
|---|---|---|---|
| **bat** | tier 1, hp 1, speed 4, size 0.9 | Always flies in a straight line to its target (a tank within 30 m, otherwise the castle), over buildings and water. | **FLY:** 4 s over buildings and water. If the flight ends over a building, it keeps flying until it's over open ground. |
| **frog** | tier 2, hp 2, speed 2.2, size 1 | Every **3 s** it hops **25 m** toward its target over anything, in **0.6 s**. In the air it can't be hit. Landing within **5 m** of a tank costs the tank a heart, and the frog poofs. | **JUMP:** leaps **30 m** forward over anything, in 0.6 s. Landing within 5 m of a tank squashes it. |
| **spider** | tier 2, hp 3, speed 3, size 1.1 | Every **6 s**, if a tank is within **30 m**, it spits a web at it. The web travels at **18 m/s** with a **30 m** range, and buildings stop it. A tank it hits is **stuck for 1.5 s** (can't drive). | **WEB:** fires a web straight ahead. |

- **Landing:** a jump or hop only lands on open ground. If the landing spot is a building or water, the leap is shortened in 5 m steps. If nothing fits, there is no leap.
- **Waves:**
  - wave 1: slime, bat;
  - wave 2: slime, ghost, zombie, frog;
  - wave 3: zombie, brute, spider;
  - wave 4: unchanged.
- **Attacker looks** rotate through zombie, brute, ghost, slime, bat, frog, spider.
- **Art:** cartoon SVG art for all three, in the existing style.
