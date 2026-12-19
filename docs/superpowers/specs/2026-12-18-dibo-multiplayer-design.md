# Dibo — Multiplayer foundation + Monster mayhem together — Design

Status: agreed with the owner in conversation (2026-12-18); written up for approval. Builds on
`2026-12-18-dibo-quests-design.md` §7 (multiplayer decisions) and the shipped Monster mayhem quest.

## 1. Intent
Dibo is a casual driving game on real OpenStreetMap streets. The owner wants to play it **with
friends**: one player creates a game, friends join with a short code or an invite link, and they
play a round together. This milestone builds the **multiplayer foundation** (hosting, invites,
lobby, live connections) and the first multiplayer game, **Monster mayhem**, in two modes:

- **Defend together (co-op):** everyone drives a tank and defends one castle from the AI waves.
- **Defenders vs attackers:** one team defends the castle in tanks; the other team *plays as
  monsters* and tries to break in.

Street race and Rush hour (contested orders) come next, each with its own short design on top of
this foundation.

## 2. Goals, non-goals, anti-goals
**Goals**
- The game is playable from a public web address, so invite links work.
- Create a game → get a game code and invite link → friends join → lobby → play → results.
- 2–8 players; the host picks the city (bundled cities and Anywhere places) and the mode.
- Both Monster mayhem modes above, with live tanks/monsters of every player on every screen.
- Single-player Dibo keeps working exactly as today (all quests, saves, offline play).

**Non-goals (this milestone)**
- Street race and Rush hour multiplayer; war mode; joining a round already in progress.
- Accounts, friends lists, chat, voice, matchmaking with strangers, leaderboards.
- Surviving the host leaving (host migration).
- Anti-cheat: friends trust each other.

**Anti-goals**
- Any server we must run or pay for.
- Collecting personal data: players are identified only by a name they type.
- Driving that feels laggy: your own tank/monster always responds instantly.
- A knocked-out player sitting out with nothing to do.

## 3. Approaches
**Networking (owner chose A).**
| Option | Trade-off |
|---|---|
| **A (chosen)** No server of our own: the game is a static site on GitHub Pages; browsers connect directly (WebRTC); the **host's browser is the referee** (decided earlier). | Free, nothing to run. If the host closes their tab the game ends; some strict networks (offices, schools) block direct connections. |
| B A small game server on a hosting service. | More reliable, survives the host leaving; one more thing to deploy and maybe a monthly cost. |

**Introducing the browsers (owner chose PeerJS).**
| Option | Trade-off |
|---|---|
| **PeerJS (chosen)** Library with a free public signalling server; the host registers under the game code, guests connect to it. | Simple, well documented, fits host-as-referee. The free server has no uptime promise: if it's down, games can't start (running games continue). |
| Trystero | Signalling over public BitTorrent/Nostr networks, no single server; slower, less predictable joining, built for equal peers (we'd build the host logic). |

**Attacker side of "defenders vs attackers" (owner chose A).**
| Option | Trade-off |
|---|---|
| **A (chosen)** Attackers drive cartoon monsters with the same controls. | Nothing new to learn; reuses driving and monster art. |
| B Attackers command waves by tapping the map. | Strategic, but a new way to play and fiddly on phones. |
| C Attackers drive tanks and shoot a castle with health. | Simple, but becomes a shoot-out and loses the monster charm. |

## 4. Hosting
- Deploy the built site to **GitHub Pages** from `main` with a GitHub Actions workflow; address
  `https://nguyentrucdn.github.io/dibo/` (the repo is public; Vite already uses `base: './'`).
- **Invite link:** `https://nguyentrucdn.github.io/dibo/?join=<CODE>` — opening it goes straight to
  the join screen with the code filled in.
- Turning Pages on is an outward-facing step: the builder confirms with the owner before the first
  deploy.

## 5. Players, codes, lobby
- **Name:** asked once (max 12 characters), remembered in settings; editable in the lobby.
- **Menu:** a new **Play with friends** button → **Create a game** or **Join a game**.
- **Create:** pick a place (the three cities + recent Anywhere places), pick a mode (Defend
  together / Defenders vs attackers). The game gets a **code** like `DIBO-7KQ` (3 characters from an
  alphabet without look-alikes: no 0/O, 1/I/L); the host registers with PeerJS as
  `dibo-<code>`; on a clash, a new code is drawn.
- **Join:** type the code or open an invite link → enter name → join the lobby.
- **Lobby** (all players see it):
  ```
    Game  DIBO-7KQ          🔗 Copy invite link
    Hanoi Old Quarter · Defenders vs attackers
    ─────────────────────────────
    🛡 Defenders: Truc (host), Minh
    👾 Attackers: Lan, An
                      [ Start ]   (host only)
  ```
  Co-op shows one list. In versus, new players join the smaller team; anyone can switch sides
  before Start. The host can start with ≥ 2 players (versus: ≥ 1 per side). Max 8 players; a 9th
  is told the game is full. Once started, the code no longer accepts joins.
- **Phones switching apps:** sharing the invite usually means switching to a chat app, which can
  pause the page. When the host comes back, the game re-registers the same code and guests in the
  lobby reconnect on their own; the lobby also says "Keep this page open while friends join".
  *(designer's call)*
- **Map for guests:** bundled cities load from the site as today; for an Anywhere place the host
  sends its map (and facts) over the connection, so everyone plays the exact same streets.

## 6. Networking model
- **Host is the referee:** the host's game runs the battle simulation (monsters, goo shots, power-
  ups, castle, waves, scores, timer) for everyone.
- **Each player drives locally:** your own tank or monster moves on your own screen instantly; you
  send the host your position, heading, speed and whether you're firing, ~20 times a second. The
  host trusts these (friends).
- **Host → everyone:** a snapshot ~15 times a second with monsters, shots, power-ups, poofs, every
  player (position, heading, role, hearts, weapon, zaps, respawn timer), wave, break-ins, time
  left. Other players and monsters are drawn smoothly between snapshots (about 100 ms behind).
- **Firing:** the host decides every shot and hit. Your own barrel recoils the instant you fire;
  the goo blob itself appears with the next snapshot (a fraction of a second later). Power-ups
  likewise count when the host sees you on them. *(designer's call: keeps the referee simple and
  fair; only the blob's appearance waits.)*
- **One-off events** (start, countdown, round over + results, player joined/left) go over the same
  reliable connection.
- **Leaving:** a guest who leaves or drops disappears from the round. If the **host** leaves,
  everyone sees "The host left the game" and returns to the menu (no coins).
- **Can't connect** (signalling server down, strict network): a clear message — "Couldn't reach
  the game. Check the code, or try another network." — and a way back to the menu.

## 7. Defend together (co-op)
Same castle, 4 waves ending in the King Slime, 5 minutes, as solo, with:
- **Bigger waves:** each wave has +50% monsters per extra player (rounded up); the King Slime's
  hit points also scale +50% per extra player.
- **Busier battlefield:** at most 8 + 4 per extra player monsters alive at once (max 24), and new
  ones arrive faster (every 1.5 s ÷ the number of players, no faster than every 0.4 s), so bigger
  waves still fit in 5 minutes. *(designer's call)*
- **Monsters target** the nearest tank within 30 m, otherwise the nearest side of the castle.
- **Power-ups:** whoever drives over one gets it.
- **Hearts:** each player has 3. Out of hearts → the tank poofs and **respawns at the castle after
  5 s** with full hearts and blaster level 1.
- **Win:** all waves cleared. **Lose:** any monster breaks in, or time runs out.
- **Results:** "Castle saved!" / "The monsters broke in!"; every player ranked by monsters zapped,
  the top one marked **MVP**. Each player's coins go to their own save: zaps × 3, plus 50 each if
  the castle was saved.

## 8. Defenders vs attackers
- **Defenders** play exactly as in co-op (tanks, goo, power-ups, hearts, respawn at the castle).
- **Attackers** each drive a cartoon monster (players take turns down the list: zombie, brute,
  ghost, slime) with the normal driving controls:
  - Top speed 11 m/s (tanks: 14), so defenders can catch them.
  - 3 hit points; any blaster level hurts them. Zapped → poof, respawn after 3 s at a road point
    250–400 m from the castle.
  - Touching a defender's tank squashes it: the defender loses a heart and a blaster level and gets
    1 s of protection, as with any monster hit; the attacker bounces off and can't squash anyone
    for 2 s, so ramming over and over doesn't work. *(designer's call)*
  - The monster kinds are only looks: every attacker has the same size, speed and hit points.
    *(designer's call)*
  - Touching the castle wall (castle radius + WALL_M) = **a break-in**: the attacker poofs and
    respawns as above.
- **AI waves still come** as cover for the attackers, at half the solo count; an AI monster
  reaching the wall also counts as a break-in. Waves repeat (with the boss) until time runs out.
- **Win:** attackers at **3 break-ins**; defenders if the castle holds for **5 minutes**.
- **HUD:** both sides see break-ins `🏰 1/3` and the time; attackers get a radar showing the
  castle and defenders; defenders keep the fight radar.
- **Results:** winning side, then each team's players with zaps (defenders) or break-ins and
  squashes (attackers). Coins: 30 to each player on the winning team, 10 to the others, plus 3 per
  zap / 10 per break-in.

## 8b. What a round does to your save *(designer's call)*
A multiplayer round counts like a solo run for **every** player: coins, the run count (and so the
level), the streets you uncovered (fog) and explored %, and "Continue" opening that place. A guest
who played an Anywhere place the host sent gets it added to their recent places (with its map
re-downloaded like any Anywhere place next time).

## 9. Constraints
- TypeScript strict, Phaser 3.90, Vite, Vitest. New dependency: `peerjs` (only).
- Game rules stay plain data + pure functions, testable without Phaser or a network: the battle
  simulation takes every player's inputs and returns the next state; the network layer only
  carries messages. Solo Monster mayhem behaves exactly as today.
- Snapshots stay small (aim < 8 KB) at 15 Hz with 8 players and a full wave.
- Phones first: everything usable at 360 px wide, touch controls as today.
- No personal data beyond the typed name; nothing stored online.

## 10. Left to the builder
- Message format and how snapshots are packed; interpolation details.
- How the solo fight code is generalised to many players (one simulation for solo and
  multiplayer is preferred).
- Exact lobby/menu layout and copy beyond what's above; attacker monster tinting by team.
- Sending large Anywhere maps over the connection (chunking, progress bar).
- The GitHub Actions workflow details.
