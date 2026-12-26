import Phaser from 'phaser';
import { cleanName, loadSave, loadSettings, writeSettings } from '../game/save';
import type { MapData } from '../map/types';
import { CITIES } from '../map/cities';
import { inviteUrl } from '../net/codes';
import { canStart } from '../net/lobby';
import { clearMatch, setMatch } from '../net/matchContext';
import { peerHub, peerJoin } from '../net/peerLink';
import type { LobbyState, StartMsg } from '../net/protocol';
import { waitForRound } from '../net/roundStart';
import type { GuestSession, HostSession } from '../net/session';
import { STRINGS } from '../strings';
import { beginCity } from './beginCity';
import { safeStorage } from './context';
import { canChoose3d, retry3d, was3dTooSlow } from './look3d';
import { css, el } from './dom';
import { joinText } from './FriendsScene';
import { placeCity, type LoadedPlace } from './loadPlace';

type Data = { role: 'host'; session: HostSession; loaded?: LoadedPlace } | { role: 'guest'; session: GuestSession };

/** Waits before each try at winning the connection back: at once, then 1, 2, 4 and 8 s (about 15 s in all). */
const BACKOFF_MS = [0, 1000, 2000, 4000, 8000];
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

const placeName = (p: LobbyState['place']): string =>
  p.kind === 'city' ? CITIES.find(c => c.id === p.id)?.name ?? p.id : p.place.name;

/**
 * The lobby everyone sees before a match: code and invite link, place and mode, who's on which side. The host starts
 * it; then every player builds the same round and the 'run' scene takes over (with the match in matchContext).
 */
export class LobbyScene extends Phaser.Scene {
  private root: HTMLDivElement | null = null;

  constructor() { super('lobby'); }

  create(data: Data) {
    this.input.keyboard?.clearCaptures();
    const root = (this.root = el('div', css.wrap));
    const panel = el('div', css.panel);
    root.append(panel);
    document.body.append(root);
    /** False once this lobby is gone, even if the scene is opened again later for another game. */
    const alive = () => this.root === root;

    const { session } = data;
    let lobby: LobbyState = data.role === 'host' ? data.session.state : { code: '', place: { kind: 'city', id: '' }, mode: 'coop', players: [], started: false };
    /** Set when the round begins: from here on, losing the host means the game is over. */
    let started = false;

    const title = el('h1', css.h1);
    const copy = el('button', css.ghost, STRINGS.mpCopyInvite);
    const copyNote = el('div', css.status);
    const what = el('p', css.p);
    what.style.margin = '12px 0 4px';
    what.style.fontWeight = '600';
    const keepOpen = el('p', css.p, `📱 ${STRINGS.mpKeepOpen}`);
    const lists = el('div', '');
    const switchBtn = el('button', css.ghost, STRINGS.mpSwitchSide);
    switchBtn.style.marginTop = '10px';
    const startBtn = el('button', css.btn, STRINGS.mpStart);
    startBtn.style.width = '100%';
    startBtn.style.marginTop = '14px';
    const status = el('div', css.status);
    const leave = el('button', css.back, STRINGS.mpLeave);
    // Your name: tap your own entry (or the pencil) to change it, before the start.
    const renameBtn = el('button', css.ghost, STRINGS.mpRename);
    renameBtn.style.marginTop = '10px';
    const renameForm = el('form', css.row);
    renameForm.style.display = 'none';
    renameForm.style.marginTop = '10px';
    const renameInput = el('input', css.input);
    renameInput.maxLength = 12;
    renameInput.placeholder = STRINGS.mpNamePlaceholder;
    renameInput.setAttribute('aria-label', STRINGS.mpYourName);
    const renameSave = el('button', css.btn, STRINGS.mpSave);
    renameSave.type = 'submit';
    renameForm.append(renameInput, renameSave);
    // You see the game the way it was made, unless you choose the other for yourself (on this device, this game only).
    let mine: boolean | null = null;
    const flat = () => mine ?? (lobby.flat === true || was3dTooSlow());
    const lookRow = el('div', `${css.row};align-items:center;margin-top:10px`);
    const showLook = () => {
      const now = !flat();
      lookRow.replaceChildren(el('span', 'flex:1;color:#5d4037;font-size:14px', STRINGS.mpLook), ...[true, false].map(on => {
        const b = el('button', now === on ? css.btn : `${css.ghost};width:auto`, on ? STRINGS.look3d : STRINGS.look2d);
        b.setAttribute('aria-pressed', String(now === on)); b.onclick = () => { mine = !on; if (on) retry3d(); showLook(); }; return b;
      }));
    };
    if (!canChoose3d()) lookRow.style.display = 'none';
    panel.append(title, copy, copyNote, what, keepOpen, lists, renameBtn, renameForm, lookRow, switchBtn, startBtn, status, leave);
    const editName = () => {
      if (started) return;
      renameBtn.style.display = 'none';
      renameForm.style.display = 'flex';
      renameInput.value = lobby.players.find(p => p.id === session.id)?.name ?? '';
      renameInput.focus();
      renameInput.select();
    };
    renameBtn.onclick = editName;
    renameForm.onsubmit = e => {
      e.preventDefault();
      const n = cleanName(renameInput.value);
      if (!n) { renameInput.focus(); return; }
      const storage = safeStorage();
      writeSettings(storage, { ...loadSettings(storage), name: n });
      session.rename(n);
      renameForm.style.display = 'none';
      renameBtn.style.display = 'block';
    };


    const render = (s: LobbyState) => {
      lobby = s;
      if (!alive() || started) return;
      title.textContent = STRINGS.mpGame(s.code);
      what.textContent = `${placeName(s.place)} · ${s.mode === 'coop' ? STRINGS.mpCoop : s.mode === 'raid' ? STRINGS.mpRaid : STRINGS.mpVersus} · ${s.flat ? STRINGS.look2d : STRINGS.look3d}`;
      showLook();
      const line = (p: LobbyState['players'][number]) => {
        const tags = [p.host ? STRINGS.mpHostTag : '', p.id === session.id ? STRINGS.mpYouTag : ''].filter(Boolean).join(' ');
        const row = el('div', css.item, p.name);
        row.style.cursor = 'default';
        row.style.boxSizing = 'border-box'; // a div, unlike the buttons this style was made for
        if (p.id === session.id) {
          row.style.borderColor = '#ff7a1a';
          row.style.cursor = 'pointer';
          row.title = STRINGS.mpRename;
          row.onclick = editName;
          row.append(el('span', '', ' ✏️'));
        }
        if (tags) row.append(el('span', css.small, tags));
        return row;
      };
      const group = (label: string, ps: LobbyState['players']) => [el('div', css.h2, `${label} (${ps.length})`), ...ps.map(line)];
      lists.replaceChildren(...(s.mode !== 'versus'
        ? group(STRINGS.mpPlayers, s.players)
        : [...group(STRINGS.mpDefenders, s.players.filter(p => p.role === 'defender')), ...group(STRINGS.mpAttackers, s.players.filter(p => p.role === 'attacker'))]));
      switchBtn.style.display = s.mode === 'versus' ? 'block' : 'none';
      if (data.role === 'host') {
        const ok = canStart(s);
        startBtn.disabled = !ok;
        startBtn.style.opacity = ok ? '1' : '0.5';
        startBtn.style.cursor = ok ? 'pointer' : 'default';
        if (!status.dataset.busy) status.textContent = ok ? '' : s.mode !== 'versus' ? STRINGS.mpNeedTwo : STRINGS.mpNeedSides;
      } else {
        startBtn.style.display = 'none';
        if (!status.dataset.busy) status.textContent = STRINGS.mpWaitingHost;
      }
    };
    /** A passing note (reconnecting...) that the regular hint mustn't overwrite; null clears it. */
    const note = (msg: string | null) => {
      if (msg === null) delete status.dataset.busy;
      else status.dataset.busy = '1';
      status.textContent = msg ?? '';
      render(lobby);
    };

    /** The game is over for us: say why, with a way back to the menu. */
    const end = (msg: string) => {
      if (!alive()) return;
      started = true; // stop re-rendering the lobby
      const back = el('button', css.btn, STRINGS.back);
      back.onclick = () => this.scene.start('menu');
      panel.replaceChildren(el('h1', css.h1, STRINGS.mpTitle), el('p', css.p, msg), back);
      clearMatch();
    };

    copy.onclick = () => {
      const url = inviteUrl(location.origin, location.pathname, lobby.code);
      const fallback = () => {
        const box = el('input', css.input);
        box.readOnly = true;
        box.value = url;
        box.style.width = '100%';
        box.style.boxSizing = 'border-box';
        box.onfocus = () => box.select();
        copyNote.replaceChildren(el('div', '', STRINGS.mpCopyFallback), box);
        box.focus();
        box.select();
      };
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(url).then(() => { copyNote.textContent = STRINGS.mpCopied; }, fallback);
      } else fallback();
    };

    switchBtn.onclick = () => session.switchSide();

    leave.onclick = () => {
      if (data.role === 'host') data.session.close();
      else data.session.leave();
      clearMatch();
      this.scene.start('menu');
    };

    /** Everyone has the place's map: hand the round to the game. */
    const play = (start: StartMsg, map?: MapData, loaded?: LoadedPlace) => {
      const names = Object.fromEntries(lobby.players.map(p => [p.id, p.name]));
      const place = start.place.kind === 'place' ? start.place.place : undefined;
      const code = lobby.code;
      setMatch({ flat: flat(), flatRoom: lobby.flat === true, role: data.role, me: session.id, session, start, names, place, rejoin: () => peerJoin(code), rehost: () => peerHub(code) });
      if (start.place.kind === 'city') this.scene.start('boot', { cityId: start.place.id });
      else if (loaded) beginCity(this, loaded.city, loaded.map, {}, loaded.index);
      else if (place && map) beginCity(this, placeCity(place), map, {});
    };

    // Phones pause pages in the background: catch up when we're looked at again.
    let lost = false;      // host: the code's registration is gone; guest: the link to the host dropped
    let retrying = false;
    const winBack = async () => {
      if (retrying || !lost) return;
      retrying = true;
      note(data.role === 'host' ? STRINGS.mpCodeLost : STRINGS.mpReconnecting);
      for (const wait of BACKOFF_MS) {
        await sleep(wait);
        if (!alive() || !lost) break;
        if (data.role === 'host') {
          const hub = await peerHub(lobby.code).catch(() => null); // 'taken' for a while: the old registration lingers
          if (!hub) continue;
          if (!alive()) { hub.close(); break; }
          lost = false;
          data.session.rehost(hub);
        } else {
          const link = await peerJoin(lobby.code).catch(() => null);
          if (!link) continue;
          if (!alive()) { link.close(); break; }
          lost = false;
          data.session.reconnect(link);
        }
      }
      retrying = false;
      if (!alive()) return;
      if (!lost) note(null);
      else if (data.role === 'guest') end(STRINGS.mpUnreachable);
      else note(STRINGS.mpUnreachable); // guests already here stay connected; try again when the page is next shown
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void winBack(); };
    document.addEventListener('visibilitychange', onVisible);
    // Closing the tab: tell the others rather than leaving them to time out.
    const onPageHide = (e: PageTransitionEvent) => {
      if (e.persisted) return;
      if (data.role === 'host') data.session.close();
      else data.session.leave();
    };
    window.addEventListener('pagehide', onPageHide);

    this.events.once('shutdown', () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pagehide', onPageHide);
      root.remove();
      this.root = null;
    });

    if (data.role === 'host') {
      const host = data.session;
      host.onLobby(render);
      host.onHubLost(() => {
        if (!alive()) return;
        lost = true;
        if (document.visibilityState === 'visible') void winBack();
      });
      startBtn.onclick = () => {
        if (!canStart(host.state) || !alive()) return;
        const start = host.start(Math.floor(Math.random() * 2 ** 31), host.state.mode === 'raid' ? loadSave(safeStorage()).raidLevel ?? 1 : undefined);
        if (data.loaded) {
          // Guests can't download the place themselves (and might get different streets): send ours.
          host.shareMap(JSON.stringify(data.loaded.map));
        }
        play(start, undefined, data.loaded);
      };
    } else {
      const guest = data.session;
      let pending: StartMsg | null = null;
      guest.onStart(m => { pending = m; });
      // The start, and an Anywhere place's map; a guest who reconnects after the start gets both again.
      waitForRound(guest, {
        progress: pct => { if (alive()) note(STRINGS.mpGettingMap(pct)); },
        ready: (start, map) => { if (alive()) play(start, map); },
        fail: () => end(STRINGS.mpUnreachable),
      });
      guest.onLobby(render);
      guest.onHostLeft(() => end(STRINGS.mpHostLeft));
      guest.onReject(reason => end(joinText(reason)));
      guest.onDrop(() => {
        if (!alive()) return;
        if (pending) { end(STRINGS.mpHostLeft); return; } // mid-start: the round can't go on without the host
        lost = true;
        if (document.visibilityState === 'visible') void winBack();
      });
    }
  }
}
