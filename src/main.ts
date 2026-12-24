import { CitiesScene } from './scenes/CitiesScene';
import { RecordsScene } from './scenes/RecordsScene';
import { music } from './audio/music';
import { sfx } from './audio/sfx';
import { loadSettings } from './game/save';
import { safeStorage } from './scenes/context';
import Phaser from 'phaser';
import { joinCodeFromUrl } from './net/codes';
import { BreakthroughScene } from './scenes/BreakthroughScene';
import { TravelScene } from './scenes/TravelScene';
import { BootScene } from './scenes/BootScene';
import { FriendsScene } from './scenes/FriendsScene';
import { LobbyScene } from './scenes/LobbyScene';
import { MenuScene } from './scenes/MenuScene';
import { PlaceScene } from './scenes/PlaceScene';
import { QuestScene } from './scenes/QuestScene';
import { SkillScene } from './scenes/SkillScene';
import { SkyScene } from './scenes/SkyScene';
import { RunScene } from './scenes/RunScene';
import { ResultScene } from './scenes/ResultScene';
import { HudScene } from './ui/hud';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  // See-through, so that 3D Survival's picture can show from under it; the page has the background colour.
  transparent: true,
  antialias: true,
  scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
  scene: [MenuScene, CitiesScene, RecordsScene, QuestScene, SkillScene, PlaceScene, FriendsScene, LobbyScene, BootScene, TravelScene, BreakthroughScene, RunScene, SkyScene, HudScene, ResultScene],
});

// An invite link (?join=CODE) opens the join screen with the code filled in. The code is taken out of the address
// bar so a reload doesn't join again.
const joinCode = joinCodeFromUrl(location.href);
if (new URL(location.href).searchParams.has('join')) {
  const url = new URL(location.href);
  url.searchParams.delete('join');
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
}
if (joinCode) {
  // Through the menu's own scene plugin, like a button press: it swaps the menu out once it is running.
  game.events.once(Phaser.Core.Events.READY, () => game.scene.getScene('menu').scene.start('friends', { join: joinCode }));
}

// Sound: muted if the player turned it off; browsers only allow it after the first tap or key press.
sfx.setMuted(loadSettings(safeStorage()).sound === false);
music.setEnabled(loadSettings(safeStorage()).music !== false);
music.start();
// Kept for every input (cheap): iOS may suspend audio again after the page was in the background.
for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(ev, () => sfx.unlock(), { passive: true });

// Dev-only handle for manual testing from the browser console.
if (import.meta.env.DEV) (window as unknown as { __dibo: Phaser.Game }).__dibo = game;
