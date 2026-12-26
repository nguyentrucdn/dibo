import Phaser from 'phaser';
import { addRecentPlace, cleanName, loadSave, loadSettings, writeSave, writeSettings, type SavedPlace } from '../game/save';
import { raidFits } from '../game/raid/layout';
import { isCode, newCode } from '../net/codes';
import { peerHub, peerJoin } from '../net/peerLink';
import type { LobbyState } from '../net/protocol';
import { waitForWelcome, type JoinOutcome } from '../net/joinWait';
import { GuestSession, HostSession, tabId } from '../net/session';
import { STRINGS } from '../strings';
import { safeStorage } from './context';
import { css, domBar, el } from './dom';
import { forFriends, placeChoices } from './friendsPlaces';
import { battlesIn3d } from './look3d';
import { loadPlace, type LoadedPlace } from './loadPlace';
import { placeItem, placeSearch } from './placeSearch';

type Pick = { kind: 'city'; id: string; name: string } | { kind: 'place'; place: SavedPlace; name: string };
type Mode = LobbyState['mode'];

/** How many fresh codes to draw when the one picked is already someone else's. */
const CODE_TRIES = 5;

/** The message for a guest who couldn't get in (or whose host went away). */
export function joinText(reason: Exclude<JoinOutcome, 'welcome'>): string {
  switch (reason) {
    case 'hostLeft': return STRINGS.mpHostLeft;
    case 'full': return STRINGS.mpFull;
    case 'started': return STRINGS.mpStarted;
    case 'version': return STRINGS.mpReload;
    default: return STRINGS.mpUnreachable;
  }
}

const selected = (b: HTMLElement, on: boolean) => {
  b.style.borderColor = on ? '#ff7a1a' : '#d7c4a3';
  b.style.background = on ? '#fff3e0' : '#fff';
};

/**
 * Play with friends: your name (remembered), then Create a game (which game and 3D or 2D, then where) or Join a game (code).
 * Opened with `{ join: code }` from an invite link, it goes straight to Join with the code filled in.
 */
export class FriendsScene extends Phaser.Scene {
  private root: HTMLDivElement | null = null;
  private busy = false;

  constructor() { super('friends'); }

  create(data: { join?: string; error?: string; view?: 'create' | 'join' }) {
    this.busy = false;
    this.input.keyboard?.clearCaptures(); // give W/A/S/D/Space back to the text boxes
    const root = (this.root = el('div', css.wrap));
    const panel = el('div', css.panel);
    root.append(panel);
    document.body.append(root);
    this.events.once('shutdown', () => { root.remove(); this.root = null; });

    const storage = safeStorage();
    panel.append(el('h1', css.h1, STRINGS.mpTitle));
    const nameLabel = el('label', css.h2, STRINGS.mpYourName);
    nameLabel.style.display = 'block';
    const nameInput = el('input', css.input);
    nameInput.style.width = '100%';
    nameInput.style.boxSizing = 'border-box';
    nameInput.maxLength = 12;
    nameInput.placeholder = STRINGS.mpNamePlaceholder;
    nameInput.setAttribute('autocomplete', 'nickname');
    nameInput.value = loadSettings(storage).name ?? '';
    nameLabel.append(nameInput);
    const body = el('div', '');
    const status = el('div', css.status, data?.error ?? '');
    const back = el('button', css.back, STRINGS.back);
    panel.append(nameLabel, status, body, back);

    /** The name typed, saved for next time; null (and a hint) if there isn't a usable one yet. */
    const name = (): string | null => {
      const n = cleanName(nameInput.value);
      if (!n) { status.textContent = STRINGS.mpNeedName; nameInput.focus(); return null; }
      writeSettings(storage, { ...loadSettings(storage), name: n });
      return n;
    };

    const showChoice = () => {
      back.onclick = () => { if (!this.busy) this.scene.start('menu'); };
      const create = el('button', css.item, `🏰 ${STRINGS.mpCreate}`);
      const join = el('button', css.item, `🔑 ${STRINGS.mpJoin}`);
      create.onclick = () => { if (name()) { status.textContent = ''; showCreate(); } };
      join.onclick = () => { if (name()) { status.textContent = ''; showJoin(''); } };
      nameLabel.style.display = 'block';
      body.replaceChildren(el('div', css.h2, ''), create, join);
    };

    let mode: Mode = 'coop', flat = !battlesIn3d(storage);
    /** Step 1: which game, and whether it's in 3D. */
    const showCreate = () => {
      back.onclick = () => { status.textContent = ''; showChoice(); };
      const pickOf = <T>(list: [T, string][], now: T, set: (v: T) => void) => {
        const btns = list.map(([v, label]) => { const b = el('button', css.item, label); b.onclick = () => { set(v); btns.forEach((x, i) => selected(x, list[i][0] === v)); }; return b; });
        btns.forEach((b, i) => selected(b, list[i][0] === now));
        return btns;
      };
      const next = el('button', css.btn, STRINGS.mpNext);
      next.style.width = '100%';
      next.style.marginTop = '14px';
      next.onclick = () => { if (name()) { status.textContent = ''; showPlace(); } };
      nameLabel.style.display = 'block';
      body.replaceChildren(
        el('div', css.h2, STRINGS.mpPickMode), ...pickOf<Mode>([['coop', `🛡 ${STRINGS.mpCoop}`], ['versus', `⚔️ ${STRINGS.mpVersus}`], ['raid', `💥 ${STRINGS.mpRaid}`]], mode, v => { mode = v; }),
        // Everyone who joins starts with this one.
        el('div', css.h2, STRINGS.mpPickLook), ...pickOf<boolean>([[false, `⚔️ ${STRINGS.mp3d}`], [true, `🗺️ ${STRINGS.mp2d}`]], flat, v => { flat = v; }), next);
      root.scrollTop = 0;
    };

    /** Step 2: where. A tap on a place makes the game there. */
    const showPlace = () => {
      back.onclick = () => { status.textContent = ''; showCreate(); };
      const go = (pick: Pick) => { const n = name(); if (n) void this.host(n, pick, mode, flat, { body, status, back, again: showPlace }); };
      const at = (place: SavedPlace) => go({ kind: 'place', place, name: place.name });
      const { home, recent, cities } = placeChoices(loadSave(storage), loadSettings(storage)), search = placeSearch(at, () => this.root === root, STRINGS.mpShowsArea);
      nameLabel.style.display = 'none';
      body.replaceChildren(
        el('div', css.h2, STRINGS.mpPickPlace), ...search.parts,
        ...(home ? [placeItem(STRINGS.myTown, STRINGS.mpShowsArea, () => at(home))] : []),
        ...(recent.length ? [el('div', css.h2, STRINGS.recentPlaces), ...recent.map(p => placeItem(`🌍 ${p.name}`, '', () => at(p)))] : []),
        el('div', css.h2, STRINGS.mpCities), ...cities.map(c => placeItem(c.name, '', () => go({ kind: 'city', id: c.id, name: c.name }))));
      root.scrollTop = 0;
    };

    const showJoin = (code: string) => {
      back.onclick = () => { if (!this.busy) { status.textContent = ''; showChoice(); } };
      const form = el('form', css.row);
      const codeInput = el('input', css.input);
      codeInput.placeholder = STRINGS.mpCodePlaceholder;
      codeInput.autocapitalize = 'characters';
      codeInput.autocomplete = 'off';
      codeInput.spellcheck = false;
      codeInput.value = code;
      codeInput.setAttribute('aria-label', STRINGS.mpCodeLabel);
      const go = el('button', css.btn, STRINGS.mpJoinGo);
      go.type = 'submit';
      form.append(codeInput, go);
      form.onsubmit = e => {
        e.preventDefault();
        if (this.busy) return;
        const c = codeInput.value.trim().toUpperCase();
        if (!isCode(c)) { status.textContent = STRINGS.mpBadCode; codeInput.focus(); return; }
        const n = name();
        if (n) void this.join(n, c, status);
      };
      body.replaceChildren(el('div', css.h2, STRINGS.mpCodeLabel), form);
      if (code && !nameInput.value) nameInput.focus();
      else if (!code) codeInput.focus();
    };

    if (data?.join !== undefined) showJoin(data.join);
    else if (data?.view === 'create') showCreate();
    else if (data?.view === 'join') showJoin('');
    else showChoice();
  }

  /** Download the place if it's an Anywhere one, register a code (drawing another if taken) and open the lobby. Back stops it; if it fails, you pick again. */
  private async host(name: string, pick: Pick, mode: Mode, flat: boolean, ui: { body: HTMLElement; status: HTMLElement; back: HTMLElement; again: () => void }) {
    const { status } = ui, root = this.root, bar = domBar();
    let stopped = false;
    const gone = () => stopped || this.root !== root;
    const fail = (msg: string) => { if (gone()) return; ui.again(); status.textContent = msg; };
    ui.body.replaceChildren(el('div', css.h2, pick.name), bar.el);
    ui.back.onclick = () => { stopped = true; status.textContent = ''; ui.again(); };
    root!.scrollTop = 0;
    let loaded: LoadedPlace | undefined;
    if (pick.kind === 'place') {
      status.textContent = STRINGS.downloading(pick.place.name);
      const r = await loadPlace(pick.place, (m, pct) => { if (!gone()) { status.textContent = m; bar.set(pct); } });
      if (gone()) return;
      if ('fail' in r) return fail(r.fail);
      if (mode === 'raid' && !raidFits(r)) return fail(STRINGS.raidNoRoom);
      loaded = r;
      const storage = safeStorage();
      writeSave(storage, addRecentPlace(loadSave(storage), pick.place));
    }
    bar.set();
    status.textContent = STRINGS.mpCreating;
    for (let tries = 0; tries < CODE_TRIES; tries++) {
      const code = newCode(Math.random);
      try {
        const hub = await peerHub(code);
        if (gone()) { hub.close(); return; }
        const lobby: LobbyState = {
          code,
          place: pick.kind === 'city' ? { kind: 'city', id: pick.id } : { kind: 'place', place: forFriends(pick.place, name) },
          mode,
          players: [{ id: tabId(), name, role: 'defender', host: true }],
          started: false, ...(flat ? { flat: true as const } : {}),
        };
        this.scene.start('lobby', { role: 'host', session: new HostSession(hub, lobby), loaded });
        return;
      } catch (why) {
        if (gone()) return;
        if (why !== 'taken') return fail(STRINGS.mpUnreachable);
      }
    }
    fail(STRINGS.mpUnreachable);
  }

  /** Connect to the code's host and wait to be let in (or told why not). */
  private async join(name: string, code: string, status: HTMLElement) {
    this.busy = true;
    status.textContent = STRINGS.mpJoining;
    const link = await peerJoin(code).catch(() => null);
    if (!this.root) { link?.close(); return; }
    const session = new GuestSession(link, name);
    // Settles exactly once — let in, turned away, host gone, link dropped or no answer in time — so the screen is never stuck.
    const cancel = waitForWelcome(session, outcome => {
      if (!this.root) { session.leave(); return; }
      if (outcome === 'welcome') { this.scene.start('lobby', { role: 'guest', session }); return; }
      session.leave(); // hang up whatever is left of the connection
      status.textContent = joinText(outcome);
      this.busy = false;
    });
    this.events.once('shutdown', cancel);
  }
}
