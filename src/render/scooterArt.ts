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

/** The scooter in the fighting modes, the same size: gunmetal and olive, two guns fed from an ammo crate, an armoured front, knobbly tyres, and a rider in combat gear. */
export const BATTLE_SCOOTER_SVG = (() => {
  const both = (f: (up: number) => string) => f(-1) + f(1), y = (up: number, d: number) => 64 + up * d;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><defs>' +
  '<linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#90a4ae"/><stop offset="0.5" stop-color="#546e7a"/><stop offset="1" stop-color="#2f3d44"/></linearGradient>' +
  '<linearGradient id="olive" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a3b064"/><stop offset="0.5" stop-color="#74843c"/><stop offset="1" stop-color="#48541f"/></linearGradient>' +
  '<linearGradient id="gun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#78909c"/><stop offset="0.5" stop-color="#37474f"/><stop offset="1" stop-color="#1c2529"/></linearGradient>' +
  '<radialGradient id="helm" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#c3cf8a"/><stop offset="0.5" stop-color="#74843c"/><stop offset="1" stop-color="#414c1c"/></radialGradient>' +
  '</defs>' +
  '<ellipse cx="66" cy="68" rx="54" ry="28" fill="#000" opacity="0.22"/>' +
  // Wide knobbly tyres.
  '<rect x="92" y="53" width="26" height="22" rx="6" fill="#1b1b1b"/><path d="M96 53 V75 M102 53 V75 M108 53 V75 M114 54 V74" stroke="#5a5a5a" stroke-width="2.5"/>' +
  '<rect x="6" y="52" width="26" height="24" rx="6" fill="#1b1b1b"/><path d="M10 53 V75 M16 53 V75 M22 53 V75" stroke="#5a5a5a" stroke-width="2.5"/>' +
  // Two exhausts at the back, still hot.
  both(up => `<rect x="4" y="${y(up, 19) - 3.5}" width="24" height="7" rx="3" fill="url(#steel)" stroke="#1c2529" stroke-width="2"/><circle cx="5" cy="${y(up, 19)}" r="3" fill="#ff7043" stroke="#7f1d00" stroke-width="1.5"/>`) +
  // The deck: angular plates, with rivets.
  '<path d="M24 50 L40 43 L84 43 L100 52 L100 76 L84 85 L40 85 L24 78 Z" fill="url(#olive)" stroke="#262d10" stroke-width="4" stroke-linejoin="round"/>' +
  '<path d="M42 48 L82 48" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.4"/>' +
  both(up => `<circle cx="48" cy="${y(up, 17)}" r="1.8" fill="#262d10"/><circle cx="80" cy="${y(up, 17)}" r="1.8" fill="#262d10"/>`) +
  // A gun on each side, its belt running back to the crate.
  both(up => `<path d="M38 ${y(up, 15)} Q50 ${y(up, 30)} 64 ${y(up, 27)}" fill="none" stroke="#7a5200" stroke-width="6"/><path d="M38 ${y(up, 15)} Q50 ${y(up, 30)} 64 ${y(up, 27)}" fill="none" stroke="#ffca28" stroke-width="4" stroke-dasharray="2.5 2"/>` +
    `<rect x="60" y="${y(up, 27) - 6}" width="28" height="12" rx="3" fill="url(#steel)" stroke="#1c2529" stroke-width="2.5"/><rect x="86" y="${y(up, 27) - 3.5}" width="32" height="7" rx="2" fill="url(#gun)" stroke="#11171a" stroke-width="2"/>` +
    `<rect x="114" y="${y(up, 27) - 5}" width="10" height="10" rx="2" fill="#263238" stroke="#11171a" stroke-width="2"/><rect x="121" y="${y(up, 27) - 2}" width="4" height="4" rx="1" fill="#ff1744"/>`) +
  // The armoured front: a sloping shield with a red chevron, and two lamps.
  '<path d="M96 40 L108 46 L117 58 L117 70 L108 82 L96 88 L100 64 Z" fill="url(#steel)" stroke="#1c2529" stroke-width="3.5" stroke-linejoin="round"/>' +
  '<path d="M102 52 L111 64 L102 76" fill="none" stroke="#ff1744" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/>' +
  both(up => `<circle cx="112" cy="${y(up, 10)}" r="3" fill="#fffde7" stroke="#8a6d00" stroke-width="1.5"/>`) +
  '<rect x="88" y="42" width="6" height="44" rx="3" fill="#37474f" stroke="#11171a" stroke-width="2"/>' +
  // The rider: an armoured vest with straps, dark gloves on the bars, a helmet with a red visor.
  '<ellipse cx="64" cy="64" rx="14" ry="20" fill="#455a64" stroke="#1c2529" stroke-width="3"/><path d="M54 52 L74 52 M54 76 L74 76" stroke="#a3b064" stroke-width="4" stroke-linecap="round"/>' +
  both(up => `<path d="M68 ${y(up, 15)} Q80 ${y(up, 21)} 89 ${y(up, 18)}" stroke="#1c2529" stroke-width="9" stroke-linecap="round" fill="none"/><path d="M68 ${y(up, 15)} Q80 ${y(up, 21)} 88 ${y(up, 18)}" stroke="#546e7a" stroke-width="6" stroke-linecap="round" fill="none"/><circle cx="90" cy="${y(up, 18)}" r="4" fill="#212121"/>`) +
  '<circle cx="69" cy="64" r="13.5" fill="url(#helm)" stroke="#262d10" stroke-width="3"/><path d="M75 54 Q84 64 75 74" fill="none" stroke="#11171a" stroke-width="7" stroke-linecap="round"/><path d="M76 56 Q83 64 76 72" fill="none" stroke="#ff1744" stroke-width="3.5" stroke-linecap="round"/>' +
  '<path d="M58 64 L68 64" stroke="#262d10" stroke-width="3" stroke-linecap="round" opacity="0.7"/>' +
  // The ammo crate where the food box was, with warning stripes and its rounds showing.
  '<rect x="12" y="45" width="30" height="38" rx="4" fill="url(#olive)" stroke="#262d10" stroke-width="3.5"/>' +
  '<path d="M14.5 48 L21 48 L14.5 55 Z M14.5 62 L28 48 L35 48 L14.5 69 Z M14.5 76 L39.5 51 L39.5 58 L17 80 L14.5 80 Z M24 80 L39.5 65 L39.5 72 L31 80 Z" fill="#ffca28" opacity="0.85"/>' +
  '<rect x="19" y="55" width="16" height="18" rx="2" fill="#262d10"/>' + [23, 27, 31].map(x => `<rect x="${x - 1.4}" y="57" width="2.8" height="14" rx="1.4" fill="#ffca28" stroke="#7a5200" stroke-width="0.8"/>`).join('') +
  '</svg>';
})();
