/** Styles and a tiny element helper for the DOM screens laid over the canvas (place search, play with friends). */
export const css = {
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
  status: 'min-height:20px;margin:10px 0;color:#5d4037;font-size:14px;white-space:pre-line',
  h2: 'font-size:14px;color:#5d4037;margin:18px 0 4px',
  back: 'margin-top:18px;background:none;border:none;color:#5d4037;font-size:15px;cursor:pointer;padding:0',
};

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, style: string, text = '') => {
  const e = document.createElement(tag);
  e.style.cssText = style;
  e.textContent = text;
  return e;
};

/** A progress bar for the DOM screens; hidden until it has a percent. */
export function domBar() {
  const track = el('div', 'display:none;height:10px;margin:2px 0 10px;border-radius:5px;background:#e0d3b8;overflow:hidden');
  const fill = el('div', 'height:100%;width:0;background:#ff7a1a;border-radius:5px;transition:width .25s');
  track.append(fill);
  return {
    el: track,
    set(pct?: number) {
      track.style.display = pct === undefined ? 'none' : 'block';
      if (pct !== undefined) fill.style.width = `${pct}%`;
    },
  };
}
