# Every game in street-level 3D

**Approved** 2026-12-25. Travel the World is removed first, at the user's request.

**Why:** the user likes the street-level test and asked for 3D in Deliveries and Challenges ("replace 2D mode of these
games") and then in the Battle games.

**Goal:** the same games, seen from behind your vehicle in a 3D city. Rules, scores, coins, records and saved progress don't change.
**Not doing:** new rules or modes, slopes and real height for bridges, collisions with passers-by and passing traffic (they're scenery;
what can hit you today still can), re-balancing beyond what the new camera needs.
**It fails if** you get hit by things you couldn't see, it stutters on an ordinary phone, or somebody can't play at all.

## Approaches
| | Trade-off |
|---|---|
| **A. The run screen stays, its drawing is swapped (picked, my call)** | Rules, controls, sounds, results, saving and friends keep working; 2D stays as the fallback. RunScene's drawing must first be separated from its running. |
| B. A new screen for 3D | Clean start, but results, saving, tips, sounds and network play would exist twice. |
| C. Grow 3D Survival's screen | Built for flying; every street game would need exceptions. |

## Parts
- **`RunView`**: what a run needs drawn (state in, picture out). `FlatView` is today's 2D drawing, moved, not changed. `StreetView` is 3D.
- **City**: the test's streets, shopfronts, trees and light, rewritten as tested code (`driveTest/driveDetail/driveFolk` are throwaway).
- **Actors**: your vehicle, people, traffic, stops, gates, pup, chaos; for battles machines, monsters, bosses, items, shots, blasts.
  Monsters, the Airship, Walker and Mothership exist in 3D. New: ground machines at street height (no towers), outposts, the four
  headquarters, Fortress, Driller, the castle, mines, webs, and the ground vehicles (car, IFV, MBT, sci-fi rides, Breakthrough's seven).
- **Quality steps**: full, medium, light (no corner shading, plain trees, short view). Picked by device, lowered if frames drop.

## What the new camera needs
- Deliveries: behind and low (as in the test). Battles: higher and further back, so ground warnings can be read. V switches.
- Whatever stands between the camera and you turns see-through.
- Radar in battles, as in 3D Survival; arrows at the edge for stops and for shooters behind you.
- Ground warnings (marks, rings, lasers) are drawn over the street, never hidden by a house.
- Fog of war becomes the mini-map's job; explored % still counts. Weather is drawn as rain, snow, mist and haze.

## Fallback (my call)
A device without WebGL 2, or still under 24 frames a second at "light", gets 2D by itself. No menu choice between them.

## Order: each step is shown, then pushed only on the user's OK
| Step | Games | New |
|---|---|---|
| 1 | Classic, Batch, Combo, Taxi, Surprise | `RunView` split, city as real code, quality steps, stops, chaos, crashes, weather |
| 2 | Street race, Runaway pup | gates, countdown, pup |
| 3 | Survival | machines, monsters, items, weapons, vehicles, battle camera, radar |
| 4 | Defend the castle, Breakthrough | castle, waves, Breakthrough's vehicles and stages |
| 5 | Destroy the HQ | outposts, headquarters, camps, all bosses |
| 6 | Play with friends | teammates and monster players, both co-op and versus |

Until a game's step is live it stays 2D. 3D Survival (flying) stays as it is; it is no longer the odd one out, so no "3D games" group.

## Tests
Fingerprint tests keep proving that no rule changed. New tests: every stop, gate, enemy, monster, item and warning kind has a 3D look;
nothing solid between camera and player is left opaque; quality steps go down, and to 2D, on slow frames. Frame rate measured per step in
District 1, Hội An and Lisbon; a real phone before step 1 goes live (needs the user).

## As built (2026-12-25)
- All six steps are done and go live together, as the user asked ("complete all items in the plan and then push").
- Instead of a `RunView` split, `RunScene` keeps its flat drawing (the mini-map and the fallback) and hands the state to `StreetView`.
- **Ground warnings** are the 2D ones: `street/ink.ts` takes the same orders as Phaser's Graphics and paints them on the street, faintly through houses.
- **`battleWorld.ts`** turns any battle (solo, match, raid) into one description; `battle.ts` draws it. Neither changes a rule.
- In battles, houses behind you are cut away when they would hide you; houses make way for the castle, outposts and headquarters (cut to low walls at the edge).
- A vehicle whose nose is in a wall is drawn up to 2.4 m off, because the rules only keep its middle out.
- Not tested on a real phone.
- Later the same day, at the user's request: battles can be played in 2D or 3D (two entries in the menu, Battle and Battle 2D, and for friends' games a choice when the game is created, which each player can still change for themselves in the lobby; kept in the settings, 3D unless chosen). This replaces "no menu choice between them" for battles only.
- After playing it ("quite hard where user can't see the enemies"): of all spots within 15–60 m in Hanoi's Old Quarter only 21% are in plain view, 16% are behind houses and 63% outside the picture, and a higher camera hardly helps (23–27%). Shots go through houses, so enemies do too: a bright silhouette, a mark over each one in range, shots drawn over houses, bigger and more arrows, thinner fog in battles.
- 26 December, closer to the real cities, at the user's request: heights, looks, lanes and trees from OpenStreetMap (`npm run build-city <id> looks` renews them in a built-in city without touching its streets, houses or places). Made-up houses are gone. Houses OpenStreetMap lacks come from Overture Maps (seen from the air by Google and Microsoft; `npm run add-houses <id>`, `fitHouses.ts`): in 3D only, you can drive through them, so the rules and records stay. Shops, cafés and hotels have their own names over the door (`realPlaces.ts`). "Anywhere", and every square of map that arrives as you drive on, gets them while you play, from Overture's public tiles (`overture.ts`); that service promises nothing, so whatever isn't there in time is left out. Towers are as tall as they are in Deliveries and Challenges; in battles and Flight Survival nothing is over 19 m, because shooters stand on roofs and aircraft pass just above them.
