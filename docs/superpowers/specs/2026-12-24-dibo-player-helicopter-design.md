# Dibo: fly a helicopter in Survival

Status: approved 2026-12-24

## Intent

The user asked for an airplane or helicopter to drive, and chose two of three options: a short flight you pick up (A) and
the top of Survival's vehicle ladder (C). A Breakthrough helicopter (B) may follow. No airplane: it can't stop, and it outruns
both the view and the map download.

## Goals

- Flying feels free: over houses and water, at full speed everywhere, with the same controls.
- It's a treat, not a way to be safe: everything can still reach you.

## Non-goals and anti-goals

- Nothing changes outside Survival. The enemies' own Helicopter doesn't change.
- You never get stuck on a roof, and never lose control without a warning.
- Flying must not let you leave the loaded map.

## Approaches

1. The pickup as a boost on top of your vehicle, the ladder's helicopter as a fifth tier, sharing one "flying" rule (chosen).
2. The pickup lends you the fifth tier: simpler to explain, but hearts and guns would have to be swapped back and forth.
3. Only the tier: few runs live long enough to see it.

## A: the flight pickup

- A 🚁 disc on a street near you: the first at 0:45, the next 90 s after a flight ends. One at a time, none while you have the Gunship.
- You fly for 20 s at 1.3 times normal speed, whatever you were driving. Hearts, gun, missiles and bombs stay yours.
- The boost timer counts down, and the helicopter blinks for the last 3 s.
- Then you land. Over a building or water, it first glides by itself to the nearest street (1 to 2 s, and nothing can hurt you).

## C: the Gunship

- The upgrade after the MBT, with the same 🔧 crate and 75 s wait: 6 hearts, 1.3 times normal speed, double damage, quick fire.
- Out of hearts, you drop back to the MBT like any other step, gliding to a street first if you need to.

## In the air

The user's decision: everything can hit you while you fly, and the monsters fly too instead of keeping to the streets.

- **Every enemy hits you as it does on the ground**, with the same warnings: shells, beams, webs, mines and Moles included.
- **Monsters take off when you do.** They grow small wings, get a shadow, and come straight at you over houses and water at their
  usual speed. A Swamp witch keeps its distance in the air too. A Mole still digs: it goes straight under everything already.
- **Rammers** come straight at you as well, and houses don't stop their charge. Minelayers stay on the streets, but their mines float up to your height.
- **When you land, they land:** each one flies on to the nearest street first and then walks as before. None is left on a roof.
- Monsters look and behave as today whenever you're on the ground, and in every other mode.

Your gun, missiles and bombs hit everything from the air, and shots and missiles pass over roofs. You pick up items by flying over
them. Driving over enemies doesn't work in the air. Dash and the skills work as on the ground.

## Checks

- Every other mode plays the same (fingerprint tests).
- Tests: every enemy can hit you in the air, monsters fly straight and all get back to a street, landing from roofs and water, no leaving the map, drops from the Gunship, one disc at a time.
- The automatic driver before and after, frame time within 10%, and a look in the browser.

## Left to the builder

Art (clearly different from the enemy's: orange and white), shadow, sounds, words, and small changes to the numbers after a trial.
