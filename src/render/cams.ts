import { CAM_IDS, type CamId, type CamUse, type Settings } from '../game/save';
export { CAM_IDS, type CamId, type CamUse } from '../game/save';

/** A view angle in 3D: how far behind and above you (m), and the point it looks at: `ahead` of you, `look` high. (`driver`: from your own seat; you don't see your vehicle.) */
export type Cam = { back: number; up: number; ahead: number; look: number };
type Cams = Record<CamId, Cam>;
const C = (back: number, up: number, ahead: number, look: number): Cam => ({ back, up, ahead, look });
export const DRIVE_CAMS: Cams = { low: C(6, 2.3, 18, 1.5), behind: C(8.6, 4.5, 15, 0.9), high: C(14, 9.5, 13, 0.5), above: C(3, 34, 7, 0), driver: C(-0.6, 1.75, 20, 1.3) };
/** Battles are seen from higher up and farther back, so that you can read the ground; and from the air. */
export const BATTLE_CAMS: Cams = { low: C(11, 5.8, 22, 1.4), behind: C(16, 10.5, 17, 0.4), high: C(25, 20, 15, 0), above: C(4, 48, 9, 0), driver: C(-0.6, 2.7, 24, 1.6) };
export const AIR_CAMS: Cams = { low: C(16, 7, 40, 3), behind: C(21, 13, 34, 2), high: C(30, 24, 26, 0), above: C(4, 48, 9, 0), driver: C(-2, 1.5, 50, -3) };
/** Flight Survival: heights from where you fly. */
export const SKY_CAMS: Cams = { low: C(18, 5.5, 70, -2), behind: C(24, 12.5, 60, -4), high: C(36, 30, 40, -8), above: C(6, 75, 18, 0), driver: C(-2, 1.2, 80, -5) };

export const camOf = (s: Pick<Settings, 'cams'>, use: CamUse): CamId => s.cams?.[use] ?? 'behind';
export const withCam = (s: Settings, use: CamUse, cam: CamId): Settings => ({ ...s, cams: { ...s.cams, [use]: cam } });
export const nextCam = (c: CamId): CamId => CAM_IDS[(CAM_IDS.indexOf(c) + 1) % CAM_IDS.length];
