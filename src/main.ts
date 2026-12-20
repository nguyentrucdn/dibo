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
import { RunScene } from './scenes/RunScene';
import { ResultScene } from './scenes/ResultScene';
import { HudScene } from './ui/hud';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  backgroundColor: '#e9e1c9',
  antialias: true,
  scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
  scene: [MenuScene, QuestScene, PlaceScene, FriendsScene, LobbyScene, BootScene, TravelScene, BreakthroughScene, RunScene, HudScene, ResultScene],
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

// Dev-only handle for manual testing from the browser console.
if (import.meta.env.DEV) (window as unknown as { __dibo: Phaser.Game }).__dibo = game;
