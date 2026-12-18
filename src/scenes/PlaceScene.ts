import Phaser from 'phaser';
import { addRecentPlace, loadSave, writeSave, type SavedPlace } from '../game/save';
import type { CityDef } from '../map/cities';
import { parseOverpass } from '../map/parseOverpass';
import { bboxAround, checkPlayable, fetchOverpass, placeId, searchPlaces } from '../map/places';
import { createSpatialIndex } from '../map/spatial';
import { STRINGS } from '../strings';
import { beginCity } from './beginCity';
import { safeStorage } from './context';

const css = {
  wrap: 'position:fixed;inset:0;display:flex;justify-content:center;align-items:flex-start;overflow:auto;background:#e9e1c9;font-family:system-ui,-apple-system,sans-serif;z-index:10',
  panel: 'width:min(440px,calc(100vw - 32px));margin:32px 0;color:#222',
  h1: 'margin:0 0 6px;font-size:26px;color:#ff7a1a;-webkit-text-stroke:1px #7a3200',
  p: 'margin:0 0 16px;color:#5d4037;font-size:14px;line-height:1.4',
  row: 'display:flex;gap:8px;margin-bottom:10px',
  input: 'flex:1;font-size:16px;padding:10px 12px;border:2px solid #d7c4a3;border-radius:8px;background:#fff;min-width:0',
  btn: 'font-size:15px;font-weight:600;padding:10px 14px;border:2px solid #7a3200;border-radius:8px;background:#ff7a1a;color:#fff;cursor:pointer',
  ghost: 'font-size:15px;padding:10px 14px;border:2px solid #d7c4a3;border-radius:8px;background:#fff;color:#333;cursor:pointer;width:100%;text-align:left',
  item: 'display:block;width:100%;text-align:left;padding:10px 12px;margin:6px 0;border:2px solid #d7c4a3;border-radius:8px;background:#fff;cursor:pointer;font-size:15px',
  small: 'display:block;color:#6d6d6d;font-size:12px;margin-top:2px',
  status: 'min-height:20px;margin:10px 0;color:#5d4037;font-size:14px',
  h2: 'font-size:14px;color:#5d4037;margin:18px 0 4px',
  back: 'margin-top:18px;background:none;border:none;color:#5d4037;font-size:15px;cursor:pointer;padding:0',
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, style: string, text = '') => {
  const e = document.createElement(tag);
  e.style.cssText = style;
  e.textContent = text;
  return e;
};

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
    this.events.once('shutdown', () => { root.remove(); this.root = null; });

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
    back.onclick = () => { if (!this.busy) this.scene.start('menu'); };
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
      if (!navigator.geolocation) { status.textContent = STRINGS.locateFailed; return; }
      status.textContent = STRINGS.locating;
      navigator.geolocation.getCurrentPosition(
        pos => {
          const { latitude: lat, longitude: lon } = pos.coords;
          this.toQuest({ id: placeId(lat, lon), name: STRINGS.myLocation, lat, lon });
        },
        () => { status.textContent = STRINGS.locateFailed; },
        { enableHighAccuracy: false, timeout: 15000 },
      );
    };

    input.focus();
  }

  /** Choose the quest first; the picker comes back here with the place to download and play. */
  private toQuest(place: SavedPlace) {
    if (!this.busy) this.scene.start('quest', { target: { place } });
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
    panel.append(el('h1', css.h1, place.name), status, actions, back);
    void this.play(place, status, () => { actions.style.display = 'flex'; });
  }

  private async play(place: SavedPlace, status: HTMLElement, onFail: () => void = () => {}) {
    if (this.busy) return;
    this.busy = true;
    const done = (msg: string) => {
      if (!this.root) return;
      status.textContent = msg;
      this.busy = false;
      onFail();
    };
    status.textContent = STRINGS.downloading(place.name);
    const bbox = bboxAround(place.lat, place.lon);
    try {
      const json = await fetchOverpass(bbox, { log: m => { status.textContent = m; } });
      if (!this.root) return;                                   // left the screen while waiting
      const map = parseOverpass(json, bbox);
      const index = createSpatialIndex(map);
      const check = checkPlayable(map, index);
      if (!check.ok) return done(check.reason === 'roads' ? STRINGS.tooFewRoads : STRINGS.tooFewPlaces);
      const storage = safeStorage();
      writeSave(storage, addRecentPlace(loadSave(storage), place));
      const city: CityDef = { id: place.id, name: place.name, areaName: place.name, bbox, dataUrl: '', factsUrl: '' };
      beginCity(this, city, map, {}, index);
    } catch {
      done(STRINGS.downloadFailed);
    }
  }
}
