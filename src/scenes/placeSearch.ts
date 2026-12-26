import { homeAt, setHome } from '../game/home';
import { loadSave, writeSave, type SavedPlace } from '../game/save';
import { placeId, searchPlaces } from '../map/places';
import { STRINGS } from '../strings';
import { safeStorage } from './context';
import { css, el } from './dom';
import { canLocate, locate as findMe } from './locate';

/** One place in a list. */
export function placeItem(title: string, detail: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', css.item, title);
  if (detail) b.append(el('span', css.small, detail));
  b.onclick = onClick;
  return b;
}

/**
 * Search for a place anywhere, or use where you are (which then is your own town). `picked` is told which;
 * `alive`: whether the screen is still there when an answer comes. `note`: a line under "Use my location".
 */
export function placeSearch(picked: (p: SavedPlace) => void, alive: () => boolean, note = ''): { parts: HTMLElement[]; focus: () => void } {
  const form = el('form', css.row), input = el('input', css.input), go = el('button', css.btn, STRINGS.search);
  input.placeholder = STRINGS.searchPlaceholder; input.enterKeyHint = 'search'; input.setAttribute('aria-label', STRINGS.searchPlaceholder); go.type = 'submit';
  form.append(input, go);
  const locate = el('button', css.ghost, STRINGS.useMyLocation), status = el('div', css.status), results = el('div', '');
  if (note) locate.append(el('span', css.small, note));
  let asked = 0;   // only the last thing asked for counts
  form.onsubmit = async e => {
    e.preventDefault();
    const q = input.value.trim(), n = ++asked;
    if (!q) return;
    status.textContent = STRINGS.searching;
    results.replaceChildren();
    try {
      const hits = await searchPlaces(q);
      if (n !== asked || !alive()) return;
      status.textContent = hits.length ? '' : STRINGS.noResults;
      results.replaceChildren(...hits.map(h => placeItem(h.name, h.detail, () => picked({ id: placeId(h.lat, h.lon), name: h.name, lat: h.lat, lon: h.lon }))));
    } catch {
      if (n === asked) status.textContent = STRINGS.searchFailed;
    }
  };
  locate.onclick = () => {
    if (!canLocate()) { status.textContent = STRINGS.locateFailed; return; }
    const n = ++asked;
    status.textContent = STRINGS.locating;
    findMe().then(({ lat, lon }) => {
      if (n !== asked || !alive()) return;
      const storage = safeStorage(), save = loadSave(storage), home = homeAt(lat, lon, save.places);
      writeSave(storage, setHome(storage, save, home));
      picked(home);
    }, () => { if (n === asked) status.textContent = STRINGS.locateFailed; });
  };
  return { parts: [form, locate, status, results], focus: () => input.focus() };
}
