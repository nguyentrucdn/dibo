# Hometown Havoc

A casual browser game: deliver food, race and fight cartoon monsters on the real streets of real cities. It works on computers and phones. You see the city in 3D from behind your vehicle; on a device that is too slow for that, the game switches to a flat map by itself. Streets, houses, shop names, building heights and many trees come from OpenStreetMap, and more houses, seen from the air, from Overture Maps; no house is made up.

**Play: https://nguyentrucdn.github.io/dibo/**

## Game modes

**Deliveries**
- **Classic**: one pickup, one drop.
- **Batch run**: grab 3 orders at once and deliver them in any order.
- **Combo chain**: orders keep coming, and each one on time raises your multiplier.
- **Taxi!**: drive passengers the way they like for big tips.
- **Surprise me**: a different quest each run.

**Battle** (in 3D; **Battle 2D** in the menu has the same games on the flat map, all but Flight Survival). In 3D, enemies behind a house show through it (shooters red, monsters orange), every enemy near enough to hurt you has a mark over it, and arrows point at those outside the picture.
- **Defend the castle**: keep 4 waves of monsters off the walls.
- **Survival**: start on a scooter, collect weapons (even lasers and black holes), skills and better rides (from a car to a hover tank or a Starfighter), and last as long as you can. Time and everything you destroy count towards your high score in each city.
- **Flight Survival**: fly over the city in 3D, by day, at sunset or at night. You start in a helicopter, and each upgrade lets you choose one of two aircraft: a Jet or a Racer, then a Starfighter or a Stealth wing, then a Nova or a Saucer. Houses look the way they do in each country. Survival's enemies and weapons, plus monsters of the sky: wasps, jellyfish, a flying eye, gargoyles, a phoenix, a dragon and a serpent. It has its own high scores.
- **Breakthrough**: fight your way across the city to the flag, then on to the next city.
- **Destroy the HQ**: fight through the camps on the way, take out the outposts, then blow up the headquarters. Each level has another kind: the base, a Monster hive, a Missile silo, a Sky carrier

**Challenges**
- **Street race**: race through the gates and beat your best time.
- **Runaway pup**: follow the woofs and catch three pups.

**Play with friends**: pick a game (in 3D or 2D), then a location (search for any town, use your own, or a built-in city), and send the invite link or code. In the lobby each player can still switch their own view.
- *Defend together* and *Defenders vs attackers*: 2–8 players
- *Destroy the HQ*: 2–4 players, all on the same team

You can play in one of the built-in cities, or choose **Anywhere** to search for any town or use your location. The first time, the game offers to use your location: your own town is then the first map to choose. It's kept on your device, only to about 100 m.

## Controls

### Driving

| Key | What it does |
|---|---|
| Arrows or W A S D | Drive. Map view: press the direction you want to go. Follow view: up = go, down = brake, left/right = steer. |
| Space | Beep |
| V | In 3D: the next view angle (Low, Behind, High, Above, Driver); the View button lists them, and your choice is remembered. On the flat map: map view or follow view |
| M | Sound on/off |
| B | Music on/off |
| Esc | Back to the menu |

Hold a drive key longer to go faster.

### Fighting

| Key | What it does | Where |
|---|---|---|
| Space (hold) | Fire | All battle modes |
| Z | Dash (a jet also drops bombs, a Mech jumps and slams the ground) | All battle modes, except castle matches with friends |
| C | Use your skill | Same as Z |
| X (tap) | Fire a missile or drop a bomb (black holes open by themselves when enemies bunch up) | Survival, Flight Survival, Destroy the HQ |
| X (hold) | Switch between them | Survival, Flight Survival, Destroy the HQ |

When you play as an attacker in *Defenders vs attackers*, Space uses your skill.

### Phone

Put your thumb anywhere on the left side of the screen and drag the way you want to go; the farther, the faster. A faint stick shows where until you've used it. Tap the round buttons to beep or fire, dash, use your skill, and fire missiles or bombs.

## Development

You need Node.js 22.

```sh
npm ci            # install
npm run dev       # start a local server
npm test          # run the tests
npm run build     # type check and build into dist/
```

To download a built-in city's map again, use its id from `src/map/cities.ts`:

```sh
npm run build-city <cityId>
```

Every push to `main` runs the tests, builds the game and publishes it to GitHub Pages.

| Folder | What's in it |
|---|---|
| `src/game` | Game rules, with no drawing code |
| `src/map` | Loading and preparing maps |
| `src/net` | Playing with friends |
| `src/render`, `src/ui`, `src/scenes` | Drawing, on-screen display and screens |
| `src/input`, `src/audio` | Controls and sound |
| `public/cities` | Maps of the built-in cities |
| `tests` | Tests |
| `docs/superpowers` | Designs and plans |

Built with [Phaser](https://phaser.io), [three.js](https://threejs.org) (everything in 3D), TypeScript and Vite. Friends' games connect through [PeerJS](https://peerjs.com).

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL). More houses from [Overture Maps](https://overturemaps.org) (ODbL): Google Open Buildings (CC BY 4.0) and Microsoft building footprints.
