import type Phaser from 'phaser';

const BAR_W = 220, BAR_H = 10;

/** A progress bar just under a status text (the loading screens); hidden until it has a percent. */
export function statusBar(scene: Phaser.Scene, status: Phaser.GameObjects.Text) {
  const g = scene.add.graphics();
  return (pct?: number) => {
    g.clear();
    if (pct === undefined) return;
    const b = status.getBounds(), x = b.centerX - BAR_W / 2, y = b.bottom + 10;
    g.fillStyle(0x000000, 0.12).fillRoundedRect(x, y, BAR_W, BAR_H, BAR_H / 2);
    if (pct > 0) g.fillStyle(0x1565c0, 1).fillRoundedRect(x, y, Math.max(BAR_H, (BAR_W * pct) / 100), BAR_H, BAR_H / 2);
  };
}
