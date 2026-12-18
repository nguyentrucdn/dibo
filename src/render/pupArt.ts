import type { PupMode } from '../game/quests/types';

/**
 * Hand-drawn cartoon puppy (SVG, 128×128, upright like the monsters): a round body, floppy ears, a waggy
 * tail, a red collar with a gold tag, and a happy face. Faces right; the scene flips it to face its way.
 */
export const PUP_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><defs>' +
  '<radialGradient id="fur" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="#fff3e0"/><stop offset="0.5" stop-color="#f0b76a"/><stop offset="1" stop-color="#b9772d"/></radialGradient>' +
  '<radialGradient id="ear" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#a0612a"/><stop offset="1" stop-color="#5d3412"/></radialGradient>' +
  '</defs>' +
  '<ellipse cx="62" cy="114" rx="38" ry="7" fill="#000" opacity="0.2"/>' +
  // Tail (waggy curl), body and legs.
  '<path d="M24 74 Q8 64 14 48 Q20 60 30 66 Z" fill="url(#fur)" stroke="#6b3d12" stroke-width="3.5" stroke-linejoin="round"/>' +
  '<ellipse cx="56" cy="84" rx="34" ry="22" fill="url(#fur)" stroke="#6b3d12" stroke-width="4"/>' +
  '<rect x="32" y="96" width="12" height="16" rx="6" fill="#f0b76a" stroke="#6b3d12" stroke-width="3"/>' +
  '<rect x="66" y="96" width="12" height="16" rx="6" fill="#f0b76a" stroke="#6b3d12" stroke-width="3"/>' +
  '<ellipse cx="44" cy="80" rx="10" ry="7" fill="#fff" opacity="0.35"/>' +
  '<ellipse cx="58" cy="92" rx="8" ry="5" fill="#8d5524" opacity="0.5"/>' +
  // Head with floppy ears, a big nose, sparkly eyes, a grin and a little tongue.
  '<circle cx="84" cy="50" r="28" fill="url(#fur)" stroke="#6b3d12" stroke-width="4"/>' +
  '<path d="M62 34 Q50 40 54 66 Q64 62 68 44 Z" fill="url(#ear)" stroke="#3e2108" stroke-width="3" stroke-linejoin="round"/>' +
  '<path d="M104 32 Q118 40 112 64 Q102 58 100 42 Z" fill="url(#ear)" stroke="#3e2108" stroke-width="3" stroke-linejoin="round"/>' +
  '<ellipse cx="76" cy="38" rx="8" ry="4.5" transform="rotate(-25 76 38)" fill="#fff" opacity="0.6"/>' +
  '<ellipse cx="80" cy="50" rx="5.5" ry="6.5" fill="#fff" stroke="#1d1d1d" stroke-width="2"/><circle cx="81" cy="52" r="3.3" fill="#1d1d1d"/><circle cx="80" cy="50" r="1.2" fill="#fff"/>' +
  '<ellipse cx="96" cy="50" rx="5.5" ry="6.5" fill="#fff" stroke="#1d1d1d" stroke-width="2"/><circle cx="97" cy="52" r="3.3" fill="#1d1d1d"/><circle cx="96" cy="50" r="1.2" fill="#fff"/>' +
  '<ellipse cx="92" cy="62" rx="6" ry="4.5" fill="#2b1a0e"/><ellipse cx="90.5" cy="60.5" rx="2" ry="1.2" fill="#fff" opacity="0.7"/>' +
  '<path d="M82 68 Q90 75 98 68" fill="none" stroke="#3e2108" stroke-width="2.5" stroke-linecap="round"/>' +
  '<path d="M88 71 Q90 80 94 71 Z" fill="#ff6f91" stroke="#c2185b" stroke-width="1.5"/>' +
  '<ellipse cx="72" cy="64" rx="5" ry="3" fill="#ff6f91" opacity="0.45"/>' +
  // Collar and tag.
  '<path d="M64 72 Q84 82 104 70" fill="none" stroke="#e53935" stroke-width="6" stroke-linecap="round"/>' +
  '<circle cx="84" cy="81" r="4.5" fill="#ffd600" stroke="#a66b00" stroke-width="1.8"/>' +
  '</svg>';

/** The pup is drawn this wide in the world: about a scooter, and close to its 4 m catch radius each side. */
export const PUP_SIZE_M = 9;
/** Sprite scale for the pup texture as loaded (`texturePx` wide), so it is PUP_SIZE_M wide in the world. */
export const pupScale = (texturePx: number) => PUP_SIZE_M / texturePx;

/** Idle motion per mood: trotting hops, faster bounding when fleeing, a nose-down wiggle when sniffing. */
export function pupPose(mode: PupMode, t: number): { sx: number; sy: number; dy: number; rot: number } {
  switch (mode) {
    case 'wander': { const s = Math.sin(t * 8); return { sx: 1, sy: 1 - Math.abs(s) * 0.03, dy: -Math.abs(s) * 0.35, rot: s * 0.05 }; }
    case 'flee': { const s = Math.sin(t * 16); return { sx: 1 + Math.abs(s) * 0.05, sy: 1 - Math.abs(s) * 0.06, dy: -Math.abs(s) * 0.7, rot: s * 0.1 }; }
    case 'tired': { const s = Math.sin(t * 5); return { sx: 1, sy: 1 - Math.abs(s) * 0.02, dy: -Math.abs(s) * 0.2, rot: s * 0.04 }; }
    case 'sniff': return { sx: 1, sy: 0.97, dy: 0, rot: 0.08 + Math.sin(t * 10) * 0.04 };
  }
}
