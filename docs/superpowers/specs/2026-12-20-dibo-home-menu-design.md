# Dibo — home menu as a one-screen hub

**Why:** the home page had become one long scrolling list (8 city cards, then the modes), with the newer modes below the
fold. The user approved a one-screen hub with the modes up front.

**Design (approved sketch):**
- Top: Dibo, level and coins, 🔊/🎵 toggles; ▶ Continue (as now: the last city, or the Travel trip).
- A 2-column grid of mode tiles, each with an icon, a title and a live subtitle:
  - 🛵 Deliveries: opens a new City screen (the old city grid with explored %), then the quest picker as now. Back from the quest picker returns to the city screen.
  - ✈️ Travel the world: shows the trip in progress.
  - 🚩 Breakthrough: shows the stage in progress, or the best run.
  - 👥 Play with friends.
  - 🌍 Anywhere.
  - 🏆 Records: a new screen with every best — the Breakthrough best run, cities flown on Travel, and per city: explored %, Survival best, longest chain and fastest race.
- New game stays as a small link at the bottom. The menu still scrolls on very short screens.

**Approaches:** a hub with sub-screens (chosen) vs. tabs on one screen (more Phaser UI to build, and harder to read
on phones) vs. collapsible sections (still long).
