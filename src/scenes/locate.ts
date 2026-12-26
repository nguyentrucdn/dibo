/** Whether this device can say where it is (browsers only tell pages with a secure address). */
export const canLocate = (): boolean => !!navigator.geolocation && window.isSecureContext;
/** Where you are; the browser asks you first, unless you've said yes before. Fails if you say no, or it can't tell. */
export const locate = (): Promise<{ lat: number; lon: number }> => new Promise((yes, no) => {
  navigator.geolocation.getCurrentPosition(p => yes({ lat: p.coords.latitude, lon: p.coords.longitude }), no, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600_000 });
});
/** Whether the browser would tell without asking. (Some can't say: then no.) */
export const mayLocate = async (): Promise<boolean> => { try { return canLocate() && (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; } catch { return false; } };
