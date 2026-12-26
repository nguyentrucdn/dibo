import Phaser from 'phaser';
import { raidFits } from '../game/raid/layout';
import { addRecentPlace, loadSave, loadSettings, writeSave, type SavedPlace } from '../game/save';
import { STRINGS } from '../strings';
import { beginCity } from './beginCity';
import { safeStorage } from './context';
import { css, domBar, el } from './dom';
import { loadPlace } from './loadPlace';
import { placeItem, placeSearch } from './placeSearch';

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
    const search = placeSearch(p => this.toQuest(p), () => this.root === root);
    panel.append(...search.parts);

    const recent = loadSave(safeStorage()).places ?? [];
    if (recent.length) {
      panel.append(el('div', css.h2, STRINGS.recentPlaces));
      for (const p of recent) panel.append(placeItem(p.name, '', () => this.toQuest(p)));
    }
    const back = el('button', css.back, STRINGS.back);
    back.onclick = () => { if (!this.busy) this.scene.start('cities'); };
    panel.append(back);

    search.focus();
  }

  /** The game was chosen before the place: download it and play. */
  private toQuest(place: SavedPlace) {
    if (!this.busy) this.scene.restart({ place });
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
    beginCity(this, loaded.city, loaded.map, {});
  }
}
