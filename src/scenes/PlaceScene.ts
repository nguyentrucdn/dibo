import Phaser from 'phaser';
import { raidFits } from '../game/raid/layout';
import { addRecentPlace, loadSave, loadSettings, writeSave, type SavedPlace } from '../game/save';
import { homeAt, setHome } from '../game/home';
import { placeId, searchPlaces } from '../map/places';
import { STRINGS } from '../strings';
import { beginCity } from './beginCity';
import { safeStorage } from './context';
import { css, domBar, el } from './dom';
import { canLocate, locate as findMe } from './locate';
import { loadPlace } from './loadPlace';

/** "Anywhere": search (Nominatim) or geolocate, download that square from Overpass, check it's playable, play. */
export class PlaceScene extends Phaser.Scene {
  private root: HTMLDivElement | null = null;
  private busy = false;

  constructor() { super('place'); }

  create(data: { place?: SavedPlace }) {
    this.busy = false;
    // The driving controls reserve W/A/S/D/Space/arrows page-wide; give them back so the search box can type.
    // (They're claimed again when the next run's HUD sets up its keys.)
    this.input.keyboard?.clearCaptures();
    const root = (this.root = el('div', css.wrap));
    const panel = el('div', css.panel);
    root.append(panel);
    document.body.append(root);
    this.events.once('shutdown', () => { root.remove(); if (this.root === root) this.root = null; });

    // A place was already chosen (quest picker, Continue): just load it, don't show the search again.
    if (data?.place) { this.showLoading(panel, data.place); return; }

    panel.append(el('h1', css.h1, STRINGS.pickTitle), el('p', css.p, STRINGS.pickIntro));
    const form = el('form', css.row);
    const input = el('input', css.input);
    input.placeholder = STRINGS.searchPlaceholder;
    input.enterKeyHint = 'search';
    const go = el('button', css.btn, STRINGS.search);
    go.type = 'submit';
    form.append(input, go);
    const locate = el('button', css.ghost, STRINGS.useMyLocation);
    const status = el('div', css.status);
    const results = el('div', '');
    panel.append(form, locate, status, results);

    const recent = loadSave(safeStorage()).places ?? [];
    if (recent.length) {
      panel.append(el('div', css.h2, STRINGS.recentPlaces));
      for (const p of recent) panel.append(this.item(p.name, '', () => this.toQuest(p)));
    }
    const back = el('button', css.back, STRINGS.back);
    back.onclick = () => { if (!this.busy) this.scene.start('cities'); };
    panel.append(back);

    form.onsubmit = async e => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q || this.busy) return;
      status.textContent = STRINGS.searching;
      results.replaceChildren();
      try {
        const hits = await searchPlaces(q);
        status.textContent = hits.length ? '' : STRINGS.noResults;
        for (const h of hits) results.append(this.item(h.name, h.detail, () =>
          this.toQuest({ id: placeId(h.lat, h.lon), name: h.name, lat: h.lat, lon: h.lon })));
      } catch {
        status.textContent = STRINGS.searchFailed;
      }
    };
    locate.onclick = () => {
      if (this.busy) return;
      if (!canLocate()) { status.textContent = STRINGS.locateFailed; return; }
      status.textContent = STRINGS.locating;
      findMe().then(({ lat, lon }) => {
        if (this.root !== root) return;
        const storage = safeStorage(), save = loadSave(storage), home = homeAt(lat, lon, save.places);
        writeSave(storage, setHome(storage, save, home));
        this.toQuest(home);
      }, () => { status.textContent = STRINGS.locateFailed; });
    };

    input.focus();
  }

  /** The game was chosen before the place: download it and play. */
  private toQuest(place: SavedPlace) {
    if (!this.busy) this.scene.restart({ place });
  }

  private item(title: string, detail: string, onClick: () => void) {
    const b = el('button', css.item, title);
    if (detail) b.append(el('span', css.small, detail));
    b.onclick = onClick;
    return b;
  }

  /** Loading screen for a chosen place: its name, progress, Back; on failure, Try again / Pick another place. */
  private showLoading(panel: HTMLElement, place: SavedPlace) {
    const status = el('div', css.status);
    const actions = el('div', css.row);
    actions.style.display = 'none';
    const retry = el('button', css.btn, STRINGS.tryAgain);
    retry.onclick = () => this.scene.restart({ place });
    const other = el('button', css.ghost, STRINGS.pickAnotherPlace);
    other.style.width = 'auto';
    other.onclick = () => this.scene.restart({});
    actions.append(retry, other);
    const back = el('button', css.back, STRINGS.back);
    back.onclick = () => this.scene.start('menu');       // safe mid-download: play() checks this.root
    const bar = domBar();
    panel.append(el('h1', css.h1, place.name), status, bar.el, actions, back);
    void this.play(place, status, bar.set, () => { actions.style.display = 'flex'; });
  }

  private async play(place: SavedPlace, status: HTMLElement, setBar: (pct?: number) => void, onFail: () => void = () => {}) {
    if (this.busy) return;
    this.busy = true;
    const root = this.root;
    const done = (msg: string) => {
      if (this.root !== root) return;
      status.textContent = msg;
      setBar();
      this.busy = false;
      onFail();
    };
    status.textContent = STRINGS.downloading(place.name);
    const loaded = await loadPlace(place, (m, pct) => { status.textContent = m; setBar(pct); });
    if (this.root !== root) return;                             // left the screen while waiting (or came back for another place)
    if ('fail' in loaded) return done(loaded.fail);
    if (loadSettings(safeStorage()).quest === 'raid' && !raidFits(loaded)) return done(STRINGS.raidNoRoom);
    const storage = safeStorage();
    writeSave(storage, addRecentPlace(loadSave(storage), place));
    beginCity(this, loaded.city, loaded.map, {}, loaded.index);
  }
}
