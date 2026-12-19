/**
 * Hand-drawn cartoon delivery scooter (SVG, top-down, facing +x, 128×128 at the tank's 20 px per vehicle unit):
 * an orange scooter with a rider in a helmet and the delivery box on the back, in the taxi's style.
 */
export const SCOOTER_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><defs>' +
  '<linearGradient id="paint" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb26b"/><stop offset="0.5" stop-color="#ff7a1a"/><stop offset="1" stop-color="#d4540a"/></linearGradient>' +
  '<linearGradient id="box" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a5f"/><stop offset="1" stop-color="#b3141b"/></linearGradient>' +
  '<radialGradient id="helmet" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="#ffe082"/><stop offset="1" stop-color="#f9a825"/></radialGradient>' +
  '<linearGradient id="seat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d4037"/><stop offset="1" stop-color="#3e2723"/></linearGradient>' +
  '</defs>' +
  // Soft shadow under the whole scooter.
  '<ellipse cx="66" cy="68" rx="52" ry="22" fill="#000" opacity="0.22"/>' +
  // Wheels front and back, peeking out.
  '<rect x="94" y="57" width="22" height="14" rx="6" fill="#2b2b2b"/><rect x="100" y="59" width="10" height="10" rx="3" fill="#9e9e9e"/>' +
  '<rect x="12" y="57" width="22" height="14" rx="6" fill="#2b2b2b"/><rect x="18" y="59" width="10" height="10" rx="3" fill="#9e9e9e"/>' +
  // The body: a long rounded deck, a front apron and a shine.
  '<path d="M26 52 Q26 44 36 44 L88 46 Q104 48 108 58 L108 70 Q104 80 88 82 L36 84 Q26 84 26 76 Z" fill="url(#paint)" stroke="#7a3200" stroke-width="4" stroke-linejoin="round"/>' +
  '<path d="M38 50 L86 51" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.55"/>' +
  // Handlebars with grips and mirrors, and a headlight.
  '<rect x="90" y="36" width="6" height="56" rx="3" fill="#455a64" stroke="#263238" stroke-width="2"/>' +
  '<rect x="88" y="30" width="10" height="10" rx="4" fill="#212121"/><rect x="88" y="88" width="10" height="10" rx="4" fill="#212121"/>' +
  '<circle cx="100" cy="30" r="5" fill="#b0bec5" stroke="#455a64" stroke-width="2"/><circle cx="100" cy="98" r="5" fill="#b0bec5" stroke="#455a64" stroke-width="2"/>' +
  '<ellipse cx="111" cy="64" rx="5" ry="8" fill="#fffde7" stroke="#8a6d00" stroke-width="2"/>' +
  '<path d="M116 58 L126 54 M117 64 L127 64 M116 70 L126 74" stroke="#fff59d" stroke-width="2" stroke-linecap="round" opacity="0.8"/>' +
  // Seat.
  '<rect x="44" y="54" width="30" height="20" rx="9" fill="url(#seat)" stroke="#2b1a14" stroke-width="2.5"/>' +
  // The rider: shoulders and arms reaching to the bars, a helmet with a visor.
  '<ellipse cx="66" cy="64" rx="13" ry="20" fill="#1e88e5" stroke="#0d47a1" stroke-width="3"/>' +
  '<path d="M70 50 Q82 44 90 40 M70 78 Q82 84 90 88" stroke="#1e88e5" stroke-width="7" stroke-linecap="round" fill="none"/>' +
  '<path d="M70 50 Q82 44 90 40 M70 78 Q82 84 90 88" stroke="#0d47a1" stroke-width="1.5" stroke-linecap="round" fill="none" opacity="0.6"/>' +
  '<circle cx="70" cy="64" r="13" fill="url(#helmet)" stroke="#8a5a00" stroke-width="3"/>' +
  '<path d="M76 55 Q84 64 76 73" fill="none" stroke="#37474f" stroke-width="5" stroke-linecap="round"/>' +
  '<path d="M64 52 Q70 64 64 76" fill="none" stroke="#ff7a1a" stroke-width="3" opacity="0.9"/>' +
  // The delivery box on the back, with a lid line and a little bowl logo.
  '<rect x="8" y="44" width="34" height="40" rx="6" fill="url(#box)" stroke="#5c0a0e" stroke-width="3.5"/>' +
  '<path d="M14 50 L36 50" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity="0.5"/>' +
  '<path d="M16 62 Q25 74 34 62 Z" fill="#fff" stroke="#5c0a0e" stroke-width="1.5"/>' +
  '<path d="M21 59 q2 -4 0 -6 M27 59 q2 -4 0 -6" stroke="#fff" stroke-width="1.8" stroke-linecap="round" fill="none"/>' +
  // Tail light.
  '<rect x="5" y="58" width="5" height="12" rx="2" fill="#ff1744" stroke="#7f0000" stroke-width="1"/>' +
  '</svg>';
