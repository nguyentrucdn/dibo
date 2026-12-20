# Road shooters and Survival — short design

**Status:** approved 2026-12-20. The user approved the shooter table and the hit cost. The Survival rules are the builder's call, stated to the user before building.

## Shooters

Cartoon enemies sit beside the streets. Each one only fires while the player is within its range.

| Kind | Range | Fires |
|---|---|---|
| turret | 60 m | Every 1.6 s, a goo bolt aimed at you: 22 m/s, hits within 2.2 m. |
| catapult | 60 m | Every 3 s, a melon lobbed at where you'll be 1.2 s from now. A red ring of 4 m radius shows on the road, and the melon lands 1.5 s later. |
| spinner | 45 m | Every 4 s, 3 waves of 8 pellets in a turning spiral, 0.25 s apart: 12 m/s, hit radius 1.3 m. |
| sniper | 60 m | A red aiming line follows you for 0.75 s, then holds still for 0.25 s, then a 60 m/s shot fires along it (hit radius 1.2 m). Then 4 s of cooldown. |
| zapper | 45 m | Every 5 s, a warning stripe 30 m long from the zapper toward you. After 1.2 s a beam fires along it for 0.8 s and hits within 1.8 m of the line. |

- **Buildings:** bolts, pellets and sniper shots are stopped by buildings once they have flown 3 m. Melons and beams are not.
- **A hit:** you can't be hit again for 1.5 s.
- **Determinism:** everything is plain data, and every random number comes from the run's seed.

## In the solo quests

- **Which quests:** classic, batch, combo, taxi and pup. Not fight or race, and never in matches with friends.
- **How many:** min(8, 2 + ⌊(level − 1) / 2⌋).
- **Which kinds:**
  - turret and catapult from the start;
  - spinner from level 3;
  - sniper from level 4;
  - zapper from level 5.
- **Placement:** beside roads within 150 m of the start or of a stop, and never within 40 m of the start.
- **A hit costs:**
  - 5 s off the clock (none in taxi, which has no time penalties);
  - package mood −15;
  - a wobble.

## Survival (a new quest kind, `survival`)

- **Setup:** no stops and no chaos. You have 3 hearts, and each hit costs one; at 0 hearts the run is over.
- **Clock:** it counts up, showing the time survived.
- **Starting shooters:** 3, placed 70–130 m from you.
- **More shooters:**
  - Every 15 s another appears 80–140 m away, up to 14 in all.
  - A shooter more than 250 m from you moves to 80–140 m ahead of you.
  - New kinds unlock over time: spinner at 45 s, sniper at 90 s, zapper at 135 s.
- **Result:**
  - The run counts as a success from 60 s.
  - Stars at 60, 120 and 180 s.
  - Coins: ⌊seconds / 2⌋, plus 25 for a new best.
  - The best time for each city is saved.
- **Menus:** it's in the quest picker and in Surprise me, but not in Travel levels.

## Drawing

- **Shooters and shots:** drawn with Graphics, every frame:
  - turret: a barrel that turns toward you;
  - catapult: an arm;
  - spinner: rotating spokes;
  - sniper: a scope;
  - zapper: a lamp coil.
- **Telegraphs:** each attack is shown before it lands: the melon's ring and its arc with a shadow, the sniper's line, and the zapper's warning stripe and then its beam.
- **Radar:** shows shooters within 120 m.
- **When you're hit:** the vehicle blinks while you can't be hit again.
