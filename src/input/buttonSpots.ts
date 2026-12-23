export type Spot = { x: number; y: number; r: number };

/**
 * The round buttons in the bottom-right corner. SPECIAL sits up and to the left of FIRE, clear of the right thumb's
 * press and of the street name along the bottom; dash is directly left of FIRE and the skill directly above it.
 */
export function buttonSpots(W: number, H: number): Record<'fire' | 'special' | 'dash' | 'skill', Spot> {
  const x = W - 60, y = H - 90;
  return { fire: { x, y, r: 34 }, special: { x: x - 62, y: y - 62, r: 28 }, dash: { x: x - 88, y, r: 26 }, skill: { x, y: y - 88, r: 26 } };
}
