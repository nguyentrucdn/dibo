# Dibo — war & sci-fi look for enemies, gunfire and explosions

## Why
The road shooters are flat circles and squares, their shots are plain dots, and hits and kills are thin lines.
The user asked for better-looking enemies, gunfire, fire and explosions, in a **war and sci-fi style**.

## Goals
- Each shooter reads at a glance as a war machine with a sci-fi twist, and its type is clear from its shape.
- Every shot has a muzzle flash, a glowing projectile and an impact.
- Destroying something feels like a payoff: a flash, a fireball, smoke, debris and a scorch mark.
- Getting hit is felt: a red flash at the screen edges, sparks and a small shake.

## Non-goals
- No gameplay changes: ranges, timings, hitboxes, damage and telegraph durations stay exactly as they are (tests unchanged).
- Monsters keep their cartoon art. This work covers the machines, the shots and the effects only.

## Anti-goals
- No blood or gore.
- Effects must not hide the telegraphs (the aim line, the landing marker, the zap warning). Dodging depends on them.
- No stutter with 16 shooters and Survival's crowd on a phone.

## Approaches
1. **SVG art for the shooters, engine particles and glow for the effects (chosen).** Matches how the monster and vehicle art already work (SVG rasterised once into textures). Particles give smoke, sparks and debris cheaply.
2. Better Graphics drawing only. Cheaper, but it can't reach the detail asked for, and redrawing every frame costs more with many shooters.
3. Sprite-sheet animations. Most detail, but it needs pixel art we don't have, and it would clash with the vector art.

## Design
**Shooters (each is a base texture plus a rotating gun texture, drawn 1.6× life size as now):**

| Shooter | Body | Gun | What it fires |
|---|---|---|---|
| turret | armoured gun emplacement: riveted plates, hazard stripes, red sensor eye | twin-barrel autocannon | orange tracer bolts |
| catapult | mortar pit with sandbags | tilting mortar tube | shells with a smoke trail |
| spinner | hex-shaped sentry drone, hovering | rotating emitters | cyan plasma orbs |
| sniper | sniper nest under camouflage netting | long railgun barrel | white-blue rail slugs |
| zapper | ion pylon with glowing coils | — | jagged lightning arc |

- The catapult's landing marker becomes a red targeting reticle whose ring closes as the shell comes down. It keeps the same radius as now.
- The sniper's aim line becomes a red laser sight that thickens as it locks, the same as now.
- The zapper's warning band stays, with small arcs crawling along it.
- **Breakthrough only:** a hit shooter flashes white and shakes; at 1 hit left it smokes and sparks.

**Gunfire:**
- A muzzle flash and a smoke puff each time a shooter fires; the barrel kicks back.
- Projectiles glow (additive blend) and leave short trails.

**Your weapon (tank and Breakthrough):** the goo becomes green plasma bolts with a glow and a muzzle flash. Monsters hit by them burst in a green energy pop.

**Explosions:**
- **Shell landing:** a fireball, a shockwave ring, a smoke column and a scorch mark that fades after about 8 s. The camera shakes if the shell hits you.
- **Shooter destroyed:** a white flash, a fireball, debris, smoke, a scorch mark and a slightly bigger camera shake.
- **You are hit:** sparks at the vehicle and a red flash at the screen edges.

**How it's built:**
- New `render/shooterArt.ts` holds the SVG art (tested to parse, like the other art).
- An effects module uses Phaser particle emitters with pooled, capped counts.
- RunScene turns game events (fired, landed, hit, destroyed) into effects. Where needed, it detects them by comparing state between frames, as it already does for the tank's recoil, so the game logic stays unchanged.

**Sound (added at the user's request):** every sound is generated in the browser with WebAudio; there are no audio files.
- **Combat:**
  - turret: a short autocannon burst;
  - mortar: a thump when it fires and a whistle as the shell falls, then a boom when it lands;
  - drone: plasma "pew"s;
  - railgun: a rising charge whine, then a crack;
  - pylon: an electric buzz while it charges, then a zap;
  - your plasma shot; a monster's pop; a shooter destroyed (a big boom); taking a hit (a metallic clank); the shield absorbing a hit.
- **Everyday:**
  - the beep/horn;
  - a pick-up chime;
  - a delivery or flag reached (a fanfare);
  - a stage lost (a sad descending tune).
- **Mute:** a 🔊/🔇 button on the HUD and the M key; the choice is saved in settings.
- **When sound starts:** browsers only allow sound after a tap or key press, so the audio starts on the first input.
- **Mixing:** the same sound can play at most a few times at once, there is a master volume, and sounds from shooters far away are quieter.
- Sound never changes gameplay and is fully optional.

## Left to the builder
Exact colours, particle counts, and how the art is shaped, within the style above.
