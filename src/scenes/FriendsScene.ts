import Phaser from 'phaser';
import { cleanName, loadSave, loadSettings, writeSettings, type SavedPlace } from '../game/save';
import { raidFits } from '../game/raid/layout';
import { CITIES } from '../map/cities';
import { isCode, newCode } from '../net/codes';
import { peerHub, peerJoin } from '../net/peerLink';
import type { LobbyState } from '../net/protocol';
import { waitForWelcome, type JoinOutcome } from '../net/joinWait';
import { GuestSession, HostSession, tabId } from '../net/session';
import { STRINGS } from '../strings';
import { safeStorage } from './context';
import { css, domBar, el } from './dom';
import { battlesIn3d } from './look3d';
import { loadPlace, type LoadedPlace } from './loadPlace';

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
 * Play with friends: your name (remembered), then Create a game (place, mode, 3D or 2D) or Join a game (code).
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
    panel.append(nameLabel, body, status, back);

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
      body.replaceChildren(el('div', css.h2, ''), create, join);
    };

    const showCreate = () => {
      back.onclick = () => { if (!this.busy) { status.textContent = ''; showChoice(); } };
      const picks: Pick[] = [
        ...CITIES.map((c): Pick => ({ kind: 'city', id: c.id, name: c.name })),
        ...(loadSave(storage).places ?? []).map((p): Pick => ({ kind: 'place', place: p, name: `🌍 ${p.name}` })),
      ];
      let pick = picks[0];
      let mode: Mode = 'coop';
      const placeBtns = picks.map(p => {
        const b = el('button', css.item, p.name);
        b.onclick = () => { pick = p; placeBtns.forEach((x, i) => selected(x, picks[i] === p)); };
        return b;
      });
      placeBtns.forEach((b, i) => selected(b, i === 0));
      const modes: [Mode, string][] = [['coop', `🛡 ${STRINGS.mpCoop}`], ['versus', `⚔️ ${STRINGS.mpVersus}`], ['raid', `💥 ${STRINGS.mpRaid}`]];
      const modeBtns = modes.map(([m, label]) => {
        const b = el('button', css.item, label);
        b.onclick = () => { mode = m; modeBtns.forEach((x, i) => selected(x, modes[i][0] === m)); };
        return b;
      });
      modeBtns.forEach((b, i) => selected(b, i === 0));
      // Everyone who joins starts with this one.
      let flat = !battlesIn3d(storage);
      const looks: [boolean, string][] = [[false, `⚔️ ${STRINGS.mp3d}`], [true, `🗺️ ${STRINGS.mp2d}`]];
      const lookBtns = looks.map(([f, label]) => {
        const b = el('button', css.item, label);
        b.onclick = () => { flat = f; lookBtns.forEach((x, i) => selected(x, looks[i][0] === f)); };
        return b;
      });
      lookBtns.forEach((b, i) => selected(b, looks[i][0] === flat));
      const go = el('button', css.btn, STRINGS.mpCreateGo);
      go.style.width = '100%';
      go.style.marginTop = '14px';
      go.onclick = () => {
        const n = name();
        if (n && !this.busy) void this.host(n, pick, mode, flat, status);
      };
      body.replaceChildren(el('div', css.h2, STRINGS.mpPickPlace), ...placeBtns, el('div', css.h2, STRINGS.mpPickMode), ...modeBtns, el('div', css.h2, STRINGS.mpPickLook), ...lookBtns, go);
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

  /** Download the place if it's an Anywhere one, register a code (drawing another if taken) and open the lobby. */
  private async host(name: string, pick: Pick, mode: Mode, flat: boolean, status: HTMLElement) {
    this.busy = true;
    const fail = (msg: string) => {
      if (!this.root) return;
      status.textContent = msg;
      this.busy = false;
    };
    let loaded: LoadedPlace | undefined;
    if (pick.kind === 'place') {
      status.textContent = STRINGS.downloading(pick.place.name);
      const bar = domBar();
      status.after(bar.el);
      const r = await loadPlace(pick.place, (m, pct) => { status.textContent = m; bar.set(pct); });
      bar.el.remove();
      if (!this.root) return;
      if ('fail' in r) return fail(r.fail);
      if (mode === 'raid' && !raidFits(r)) return fail(STRINGS.raidNoRoom);
      loaded = r;
    }
    status.textContent = STRINGS.mpCreating;
    for (let tries = 0; tries < CODE_TRIES; tries++) {
      const code = newCode(Math.random);
      try {
        const hub = await peerHub(code);
        if (!this.root) { hub.close(); return; }
        const lobby: LobbyState = {
          code,
          place: pick.kind === 'city' ? { kind: 'city', id: pick.id } : { kind: 'place', place: pick.place },
          mode,
          players: [{ id: tabId(), name, role: 'defender', host: true }],
          started: false, ...(flat ? { flat: true as const } : {}),
        };
        this.scene.start('lobby', { role: 'host', session: new HostSession(hub, lobby), loaded });
        return;
      } catch (why) {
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
