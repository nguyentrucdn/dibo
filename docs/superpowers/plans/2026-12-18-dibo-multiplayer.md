# Multiplayer Foundation + Monster Mayhem Together Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Friends create/join a game by code or invite link and play Monster mayhem together — co-op "Defend together" or "Defenders vs attackers" — with the host's browser as referee over PeerJS.

**Architecture:** The fight rules become a multi-player battle simulation (`src/game/battle/`, pure, no Phaser/network) that the solo fight quest also runs with one player. A network layer (`src/net/`) carries messages over a small `Link` interface (PeerJS in the browser, an in-memory pair in tests); a pure lobby reducer and a match host/guest wrap the simulation. New Phaser scenes handle create/join/lobby; `RunScene` gains a match mode that drives your own vehicle locally and renders everyone from snapshots.

**Tech Stack:** TypeScript (strict), Phaser 3.90, Vite, Vitest, `peerjs` (new, only dependency added).

**Spec:** `docs/superpowers/specs/2026-12-18-dibo-multiplayer-design.md`

## Global Constraints

- Only new dependency: `peerjs`. No server of our own; PeerJS's free public signalling server; host registers as `dibo-<code>`.
- Game rules stay plain data + pure functions, testable without Phaser or a network. **Solo Monster mayhem behaves exactly as today** (every existing `tests/game/quests/fight.test.ts` test stays green, unchanged except for imports).
- Codes: `DIBO-` + 3 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no 0/O, 1/I/L). Names: 1–12 characters, remembered in settings.
- 2–8 players. Inputs guest → host ~20 Hz; snapshots host → all ~15 Hz; others drawn ~100 ms behind. Snapshot < 8 KB with 8 players and a full wave.
- Values from the spec, used verbatim: co-op waves +50% monsters per extra player (rounded up) and King Slime hp +50% per extra player; alive cap `min(24, 8 + 4 × (players − 1))`; spawn interval `max(0.4, 1.5 / players)` s; defender respawn 5 s at the castle with 3 hearts and blaster 1; attackers top speed 11 m/s, 3 hp, any blaster hurts, respawn 3 s at a road point 250–400 m from the castle, squash = defender −1 heart −1 blaster level + 1 s protection, attacker squash cooldown 2 s; versus AI waves at half the solo count, repeating with the boss until time; break-in (attacker or AI) at castle `r + WALL_M`; attackers win at 3 break-ins, defenders at 5 minutes.
- Coins: co-op zaps × 3 + 50 each if saved; versus 30 to each winner, 10 to the others, + 3 per zap, + 10 per break-in. A round counts as a run for every player (spec §8b).
- Phones first (≥ 360 px). Copy in `src/strings.ts`.
- Turning on GitHub Pages is outward-facing: ask the owner right before Task 8's deploy step. Never push without asking.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A guest drops mid-round** — their tank/monster disappears, monsters stop chasing it, the round continues for everyone else (Task 5 test).
2. **Host phone switches apps in the lobby** — on return the host re-registers the same code and lobby guests reconnect with their names/teams kept (Task 4 test with a link that closes and reopens).
3. **Two players type the same name** — both stay distinct in the lobby and results ("An", "An 2") (Task 4 test).
4. **Wrong code, full game, or a game already started** — the joiner gets a clear reason, never a hang (Task 4 test).
5. **Big rounds** — 8 players, 24 monsters, shots and items in flight still pack under 8 KB per snapshot (Task 3 test).

---

### Task 1: Battle simulation for many players (co-op), solo fight on top of it

**Files:**
- Create: `src/game/battle/battle.ts`, `src/game/battle/types.ts`
- Modify: `src/game/quests/fight.ts` (delegates to the battle), `src/game/quests/types.ts`
- Test: `tests/game/battle/coop.test.ts`; existing `tests/game/quests/fight.test.ts` must stay green

**Interfaces:**
- Produces:
  - `type BattleMode = 'solo' | 'coop' | 'versus'`, `type Role = 'defender' | 'attacker'`
  - `type BattlePlayer = { id: string; name: string; role: Role; pos: Vec2; heading: number; hearts: number; weapon: number; zaps: number; cooldownSec: number; invulnSec: number; respawnSec: number; breakIns: number; squashes: number; squashCooldownSec: number; hp: number; look: MonsterKind | null }` (`respawnSec > 0` = knocked out / waiting)
  - `type PlayerInput = { pos: Vec2; heading: number; fire: boolean }`
  - `type Battle = FightState & { mode: BattleMode; players: BattlePlayer[]; breakIns: number; over: false | 'complete' | 'overrun' | 'defeated' | 'timeout' | 'attackersWin' | 'defendersWin'; timeLeftSec: number; seed: number }` (FightState keeps castle, monsters, shots, items, poofs, wave, toSpawn, timers)
  - `startBattle(env: QuestEnv, seed: number, mode: BattleMode, players: { id: string; name: string; role: Role }[]): { battle: Battle; starts: Record<string, Vec2> }`
  - `stepBattle(b: Battle, dt: number, env: QuestEnv, inputs: Record<string, PlayerInput>): void` — players without an input this step keep their last pose.
  - `removePlayer(b: Battle, id: string): void`
  - Exported constants: `RESPAWN_DEFENDER_SEC = 5`, `aliveCap(n: number)`, `spawnEverySec(n: number)`, `waveCount(wave: number, n: number, mode: BattleMode)`.
- Solo `fight` keeps its `QuestState`/`counters` shape (hearts, zaps, weapon) by mapping to/from `players[0]`; `mode: 'solo'` keeps today's rules (0 hearts → `over 'defeated'`, no respawn).

- [ ] **Step 1: Write the failing tests** (`coop.test.ts`, Hanoi map like `fight.test.ts`)
  - `solo mode matches the fight quest`: `startBattle(henv, 3, 'solo', [one])` gives the same castle and first monsters as `QUESTS.fight.start(henv, 3)`.
  - `co-op waves grow +50% per extra player, rounded up`: `waveCount(0, 1, 'coop') === 6`, `(0, 2) === 9`, `(0, 3) === 12`, `(1, 4, 'coop') === 20`.
  - `the King Slime gets +50% hit points per extra player` (4 players → 25 × 2.5 = 63 rounded up).
  - `more players, busier battlefield`: `aliveCap(1) === 8`, `aliveCap(3) === 16`, `aliveCap(8) === 24`; `spawnEverySec(1) === 1.5`, `spawnEverySec(3) === 0.5`, `spawnEverySec(8) === 0.4`.
  - `monsters chase the nearest tank within 30 m, otherwise head for the castle`.
  - `each player's goo counts for that player` (zaps per player).
  - `a power-up goes to whoever drives over it`.
  - `co-op: out of hearts → knocked out, back at the castle after 5 s with 3 hearts and blaster 1; monsters ignore knocked-out tanks`.
  - `co-op: a break-in loses for everyone; clearing the last wave wins`.
  - `removePlayer: their tank is gone and monsters stop chasing it`.
- [ ] **Step 2: Run** `npx vitest run tests/game/battle tests/game/quests/fight.test.ts` — Expected: battle tests FAIL (module missing); fight tests PASS.
- [ ] **Step 3: Implement** `battle.ts` by moving `fight.ts`'s rules into per-player loops (fire/cooldown/power-up/touch per player; monsters pick the nearest *active* defender within `CHASE_M`); `fight.ts` becomes a thin wrapper (`start` → `startBattle(…'solo'…)`, `tick` → `stepBattle` with one input, counters synced).
- [ ] **Step 4: Run** the same command, then `npx vitest run` and `npx tsc --noEmit` — Expected: all PASS, fight tests unchanged.
- [ ] **Step 5: Commit** — `refactor: battle simulation for many players; solo fight runs on it`

### Task 2: Defenders vs attackers rules

**Files:**
- Modify: `src/game/battle/battle.ts`, `src/game/battle/types.ts`
- Test: `tests/game/battle/versus.test.ts`

**Interfaces:**
- Consumes: Task 1's `Battle`, `startBattle`, `stepBattle`.
- Produces: `ATTACKER_SPEED = 11`, `ATTACKER_HP = 3`, `ATTACKER_RESPAWN_SEC = 3`, `SQUASH_COOLDOWN_SEC = 2`, `BREAK_INS_TO_WIN = 3`, `ATTACKER_LOOKS: MonsterKind[] = ['zombie', 'brute', 'ghost', 'slime']`, `attackerSpawn(env: QuestEnv, b: Battle, rng: Rng): Vec2` (road point 250–400 m from the castle).

- [ ] **Step 1: Write the failing tests** (`versus.test.ts`)
  - `attackers start 250–400 m from the castle on a road, with 3 hp and looks taken in turn (zombie, brute, ghost, slime)`.
  - `any blaster level hurts an attacker; 3 hits poof it and it comes back after 3 s 250–400 m out` (zaps credited to the shooter).
  - `an attacker touching a tank squashes it: −1 heart, −1 blaster level, 1 s protection; the attacker can't squash again for 2 s` (squashes credited).
  - `an attacker at the castle wall is a break-in: counted for them, they poof and respawn`.
  - `AI monsters reaching the wall count as break-ins in versus (and don't end the round)`.
  - `3 break-ins → over 'attackersWin'`; `time runs out with fewer → over 'defendersWin'`.
  - `versus AI waves are half the solo count and repeat with the boss until time runs out`.
  - `defenders respawn at the castle after 5 s as in co-op`.
- [ ] **Step 2: Run** `npx vitest run tests/game/battle/versus.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** attackers as players with `role: 'attacker'` (their pose comes from their inputs; the battle only applies hits, squashes, break-ins and respawns). The attacker's driving speed cap is applied client-side (Task 7) via `stepVehicle`'s `speedMul = ATTACKER_SPEED / MAX_SPEED`.
- [ ] **Step 4: Run** battle tests, full suite, `tsc` — PASS.
- [ ] **Step 5: Commit** — `feat: defenders vs attackers battle rules`

### Task 3: Protocol, codes, snapshots

**Files:**
- Create: `src/net/protocol.ts`, `src/net/codes.ts`
- Test: `tests/net/protocol.test.ts`, `tests/net/codes.test.ts`

**Interfaces:**
- Consumes: `Battle`, `BattlePlayer` (Task 1).
- Produces:
  - `newCode(rng: Rng): string` (`DIBO-XXX`), `isCode(s: string): boolean` (case-insensitive, normalises to upper case), `peerIdFor(code: string): string` (`dibo-` + lower-case code), `joinCodeFromUrl(href: string): string | null` (`?join=`), `inviteUrl(origin: string, path: string, code: string): string`.
  - `type Msg` (union): guest→host `hello {name, version}`, `input {pos, heading, fire}` (`pos` rounded to 0.1 m), `switchSide {}`, `bye {}`; host→guest `welcome {you, lobby}`, `reject {reason: 'full' | 'started' | 'version'}`, `lobby {LobbyState}`, `start {seed, mode, place, roles}`, `mapChunk {i, n, data}`, `snap {Snapshot}`, `over {results}`, `hostLeft {}`.
  - `type Snapshot` and `packSnapshot(b: Battle): Snapshot`, `unpackSnapshot(s: Snapshot): Pick<Battle, …drawn fields>` — positions rounded to 0.1 m, headings to 0.01 rad, short keys.
  - `PROTOCOL_VERSION = 1`.
- [ ] **Step 1: Write the failing tests**
  - `codes`: 200 `newCode`s all match `/^DIBO-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{3}$/`; `isCode('dibo-7kq')` true, `isCode('DIBO-0OI')` false; `peerIdFor('DIBO-7KQ') === 'dibo-dibo-7kq'`; `joinCodeFromUrl('https://x/dibo/?join=dibo-7kq') === 'DIBO-7KQ'`, junk → null; `inviteUrl('https://nguyentrucdn.github.io', '/dibo/', 'DIBO-7KQ') === 'https://nguyentrucdn.github.io/dibo/?join=DIBO-7KQ'`.
  - `snapshots round-trip what the screen needs` (pack → JSON → unpack keeps monsters, shots, items, players, wave, breakIns, timeLeft within rounding).
  - `Review Focus 5 — 8 players, 24 monsters, 30 shots, 6 items, 10 poofs pack under 8 KB of JSON`.
- [ ] **Step 2: Run** `npx vitest run tests/net` — Expected: FAIL.
- [ ] **Step 3: Implement** as specified. (`peerIdFor` keeps the full code so IDs read `dibo-dibo-7kq`; fine and unambiguous.)
- [ ] **Step 4: Run** — PASS; full suite; `tsc`.
- [ ] **Step 5: Commit** — `feat: multiplayer protocol, game codes and compact snapshots`

### Task 4: Links, lobby, sessions (host + guest) over an in-memory network

**Files:**
- Create: `src/net/link.ts` (`Link` interface + `memoryLinkPair()` for tests), `src/net/peerLink.ts` (PeerJS adapter, browser only), `src/net/lobby.ts`, `src/net/session.ts`
- Modify: `package.json` (add `peerjs`)
- Test: `tests/net/lobby.test.ts`, `tests/net/session.test.ts`

**Interfaces:**
- Produces:
  - `interface Link { send(m: Msg): void; onMessage(cb: (m: Msg) => void): void; onClose(cb: () => void): void; close(): void }`
  - `interface Hub { onConnect(cb: (link: Link) => void): void; close(): void }` (host side: incoming guests)
  - `memoryNetwork(): { host(code: string): Hub | null; join(code: string): Link | null; drop(code: string): void }` — in-memory, synchronous delivery, for tests.
  - `peerHub(code): Promise<Hub>` / `peerJoin(code): Promise<Link>` in `peerLink.ts` (PeerJS; rejects with `'taken' | 'unreachable'`).
  - `type LobbyState = { code: string; place: { kind: 'city'; id: string } | { kind: 'place'; place: SavedPlace }; mode: 'coop' | 'versus'; players: { id: string; name: string; role: Role; host: boolean }[]; started: boolean }`
  - `lobbyJoin(s, id, name): LobbyState | { reject: 'full' | 'started' }` (max 8; versus joins the smaller side; duplicate names get " 2", " 3"), `lobbyLeave(s, id)`, `lobbySwitch(s, id)`, `canStart(s): boolean` (≥ 2; versus ≥ 1 per side).
  - `class HostSession { constructor(hub: Hub, lobby: LobbyState); onLobby(cb); start(seed): StartMsg; broadcast(m: Msg); onInput(cb: (id, input) => void); onLeave(cb: (id) => void); rehost(hub: Hub): void }`
  - `class GuestSession { constructor(link: Link, name: string); onWelcome(cb); onReject(cb); onLobby(cb); onStart(cb); onSnapshot(cb); onOver(cb); onHostLeft(cb); sendInput(i: PlayerInput); switchSide(); reconnect(link: Link): void }`
- [ ] **Step 1: Write the failing tests**
  - `lobby.test.ts`: max 8 then `reject 'full'`; joins after `started` → `reject 'started'`; versus fills the smaller side; switch side; `canStart` rules; `Review Focus 3 — duplicate names become "An", "An 2"`.
  - `session.test.ts` (memoryNetwork): two guests join → everyone sees the same lobby; host `start` reaches guests with seed/mode/roles; guest `sendInput` reaches host `onInput` with its id; host broadcast `snap` reaches guests; guest leaves → host `onLeave` + lobby updated; host closes → guests get `onHostLeft`; `Review Focus 4 — wrong code → join returns null → GuestSession reports 'unreachable'; full/started → onReject with the reason`; `Review Focus 2 — host's hub drops in the lobby, rehost with the same code → guests reconnect and keep names and sides`.
- [ ] **Step 2: Run** `npx vitest run tests/net` — Expected: FAIL.
- [ ] **Step 3: Implement**; `npm install peerjs`; `peerLink.ts` is a thin adapter (not unit-tested; exercised in Task 7's browser check). Guests reconnect by re-sending `hello` with the same name and a stable per-tab `id` kept in `sessionStorage`.
- [ ] **Step 4: Run** net tests, full suite, `tsc`, `npm run build` — PASS.
- [ ] **Step 5: Commit** — `feat: lobby and host/guest sessions over a pluggable link (PeerJS)`

### Task 5: Match host and guest (the round over the network)

**Files:**
- Create: `src/net/match.ts`
- Test: `tests/net/match.test.ts`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces:
  - `class MatchHost { constructor(env: QuestEnv, start: StartMsg, hostId: string); step(dt: number, myInput: PlayerInput, guestInputs: Record<string, PlayerInput>): { snapshot?: Snapshot; over?: Results }` — runs `stepBattle`, emits a snapshot every 1/15 s; `drop(id)`.
  - `class MatchGuest { push(s: Snapshot, atMs: number): void; view(nowMs: number): DrawnBattle }` — interpolates other players/monsters 100 ms behind (linear between the two snapshots around `nowMs − 100`; holds the last one if starved).
  - `type Results = { mode; winner: 'castle' | 'monsters' | 'defenders' | 'attackers'; players: { id; name; role; zaps; breakIns; squashes; coins; mvp: boolean }[] }` and `matchResults(b: Battle): Results` with the spec's coin rules.
  - `matchSaveEffect(save: SaveData, placeId: string, coins: number, fogKeys: string[], explored: number, place?: SavedPlace): SaveData` (counts as a run; adds the place to recent places for guests).
- [ ] **Step 1: Write the failing tests**
  - `the host emits ~15 snapshots a second` (60 steps of 1/60 s → 15 ± 1).
  - `the guest draws others 100 ms behind, interpolated` (two snapshots 66 ms apart; view at the midpoint + 100 ms → halfway positions).
  - `Review Focus 1 — a guest drops mid-round: drop(id) removes them; the next snapshot has no such player and no monster targets them; the round goes on`.
  - `results: co-op saved → each player 3 × zaps + 50, top zapper is MVP; co-op lost → 3 × zaps`; `versus: winners 30, others 10, + 3/zap + 10/break-in`.
  - `matchSaveEffect counts a run, adds coins, fog and explored, and adds a sent place to recent places`.
- [ ] **Step 2: Run** `npx vitest run tests/net/match.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS; full suite; `tsc`.
- [ ] **Step 5: Commit** — `feat: match host/guest with snapshots, interpolation and results`

### Task 6: Menus — name, create, join, lobby, invite links, sending maps

**Files:**
- Create: `src/scenes/FriendsScene.ts` (create/join), `src/scenes/LobbyScene.ts`, `src/net/mapTransfer.ts`
- Modify: `src/scenes/MenuScene.ts` (Play with friends button), `src/main.ts` (scenes; `?join=` opens the join screen), `src/game/save.ts` (`Settings.name?`), `src/strings.ts`
- Test: `tests/net/mapTransfer.test.ts`, `tests/game/save.test.ts`

**Interfaces:**
- Consumes: sessions (Task 4), codes (Task 3), `PlaceScene`'s place loading, `beginCity`.
- Produces: `chunkMap(json: string, size = 16000): string[]`, `class MapAssembler { add(i, n, data): string | null }` (returns the full JSON when all chunks arrived, any order); `Settings.name` (1–12 chars, trimmed; invalid → undefined).
- [ ] **Step 1: Write the failing tests**: chunks reassemble in any order; a 2 MB map is ≤ 140 chunks; duplicate chunks are harmless; settings keep a valid name and drop a 20-char or empty one.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** the pure parts, then the scenes: Menu → **Play with friends** → name (DOM input, like the place search) → **Create** (pick the 3 cities or a recent place, pick the mode) or **Join** (code input). Lobby as in spec §5 (copy invite link via `navigator.clipboard`, falls back to selectable text; "Keep this page open while friends join"; host-only Start enabled by `canStart`; switch side in versus). On `visibilitychange` → visible, the host calls `rehost` and guests `reconnect`. For an Anywhere place the host sends `mapChunk`s after `start`; guests show "Getting the map… n%". Error copy (exact): `mpUnreachable: "Couldn't reach the game. Check the code, or try another network."`, `mpFull: 'That game is full (8 players).'`, `mpStarted: 'That game has already started.'`, `mpHostLeft: 'The host left the game.'`, `mpKeepOpen: 'Keep this page open while friends join'`.
- [ ] **Step 4: Verify**: tests, `tsc`, build PASS; browser with two tabs (host + guest via `?join=`) at 390×844: lobby shows both, switch side works, Start reaches both.
- [ ] **Step 5: Commit** — `feat: play with friends — create, join, lobby and invite links`

### Task 7: Playing the match — RunScene match mode, rendering everyone, results

**Files:**
- Modify: `src/scenes/RunScene.ts`, `src/ui/hud.ts`, `src/scenes/ResultScene.ts`, `src/strings.ts`
- Test: `tests/net/matchView.test.ts`

**Interfaces:**
- Consumes: `MatchHost`/`MatchGuest` (Task 5), sessions (Task 4), monster/tank art.
- Produces: `matchHud(view: DrawnBattle, me: string): { task: string; badge: string }` (pure) — co-op: wave task + `fightBadge`; versus: `🏰 n/3` + role line; `rankLines(r: Results): string[]`.
- [ ] **Step 1: Write the failing tests**: `matchHud` for defender/attacker/knocked-out ("Back in 4…"); `rankLines` orders by zaps (co-op) and by team then score (versus), marks MVP and "(you)".
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**: `RunScene` in match mode drives only your vehicle (attackers with `speedMul = ATTACKER_SPEED / MAX_SPEED`, drawn as their monster look), sends input at 20 Hz (guest) or feeds `MatchHost` (host); draws other players (tanks with name tags; attackers as monster sprites tinted by team), monsters, shots and items from the view; your own barrel recoils locally on fire; attackers get the radar with castle + defenders; results use `rankLines` and `matchSaveEffect`.
- [ ] **Step 4: Verify**: tests/tsc/build PASS; browser, two tabs: co-op round (both tanks visible to each other, monsters move in sync, a zap by the guest counts for the guest), versus round (attacker drives a monster, a break-in counts, results rank both). Screenshot at 390×844.
- [ ] **Step 5: Commit** — `feat: play Monster mayhem together — co-op and defenders vs attackers`

### Task 8: Publish on GitHub Pages

**Files:**
- Create: `.github/workflows/pages.yml`

- [ ] **Step 1: Write** a workflow: on push to `main` → `npm ci`, `npm test`, `npm run build`, upload `dist/` with `actions/upload-pages-artifact`, deploy with `actions/deploy-pages` (permissions `pages: write`, `id-token: write`).
- [ ] **Step 2: Verify** locally: `npm run build` and `npx vite preview` serve the game under a sub-path (`--base /dibo/` check: assets load from `./`).
- [ ] **Step 3: Ask the owner** before enabling Pages (repo Settings → Pages → Source: GitHub Actions, or `gh api` with their OK) and before pushing.
- [ ] **Step 4: After the push**, confirm `https://nguyentrucdn.github.io/dibo/` loads and `?join=` opens the join screen.
- [ ] **Step 5: Commit** — `ci: deploy the game to GitHub Pages`
