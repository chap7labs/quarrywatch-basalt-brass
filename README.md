# quarrywatch-basalt-brass

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/chap7labs/quarrywatch-basalt-brass/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/chap7labs/quarrywatch-basalt-brass/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**QUARRYWATCH: Basalt & Brass** is a deterministic, browser-native 1280×720 isometric turn-based tactics game built with vanilla HTML5 Canvas, ES modules, and Web Audio synthesis — zero external network requests and zero build steps.

## Tactical Systems

### Signature Mechanic: Quarry Tremor & Cracking Ledges
Every battle takes place atop unstable tiered basalt. At the start of each round, marked **Cracking Ledges** fracture under an escalating **Quarry Tremor** cycle at round end:
- **Progressive Collapse (`2 -> 1 -> 0 -> Chasm KO`)**: Each tremor drops affected stone elevations step by step (`2 -> 1 -> 0`), and ground-level (`0`) cracking tiles collapse outright into open **Chasms** (`-1`), inflicting instant `CHASM KO!` on any unit standing there.
- **Mid-Turn Ledge Shattering & Guild Synergies**: You do not have to wait for the round-end tremor — abilities shatter Cracking Ledges immediately mid-turn:
  - **WINCHER** (`Winch Hook`) drags enemies 2 tiles onto Cracking Ledges or straight into newly opened chasms.
  - **RAMMER** (`Iron Ram`) shoves foes across cracking stone to trigger mid-turn drops and `+4 CRASH!` wall/chasm collisions.
  - **KILNER** (`Cinder Bomb`) arcs over parapets to detonate tar slicks and cinder kegs while shattering Cracking Ledges across a 3×3 blast.
  - **BOLTER** (`Crane Shot` / `Pinning Bolt`) capitalizes on `LEDGE DROP` elevation (`+15%` hit, `+2` dmg, plus `+2` Crane Shot bonus) and locks targets onto Cracking Ledges with `PINNED` (`0` move) + `EXPOSED` (`+35%` damage taken).

### Squad Guild Classes (4 Playable Units)
- **RAMMER** (`Iron Ram Breacher` — HP 28, Move 4, Armor 3, Init 6, Range 1): *Iron Ram* (1-tile shove with `+4` collision bonus, mid-turn ledge fracture, and chasm KO) and *Stone Brace* (`+3` Armor, adjacent parapet aura `BRACED`, and 1-tile Overwatch counter).
- **BOLTER** (`Crane Marksman` — HP 18, Move 4, Armor 1, Init 9, Range 5): *Crane Shot* (armor-piercing heavy bolt with `+2` Ledge Drop bonus damage) and *Pinning Bolt* (applies `PINNED` 0-move + `EXPOSED` `+35%` damage taken and sets 1-tile Overwatch).
- **KILNER** (`Kiln Demolitionist` — HP 20, Move 4, Armor 1, Init 7, Range 4): *Tar Flask* (arcs over parapets to coat a 3×3 zone in flammable tar slick) and *Cinder Bomb* (arcs over parapets to ignite tar slicks and cinder kegs in chain blasts while shattering Cracking Ledges).
- **WINCHER** (`Winch & Halberdier` — HP 22, Move 5, Armor 2, Init 10, Range 2): *Winch Hook* (pulls targets 2 tiles into Cracking Ledges, tar fire, chasms, walls, or Overwatch zones) and *Halberd Lunge* (2-tile reach with automatic Pincer crit).

### Enemy Archetypes (6 Opposing Units)
- **Crag Golem** (`Quarry Juggernaut` — HP 24, Move 3, Armor 3, Init 4): High-armor bruiser with *Quarry Slam* (1-tile knockback with `+4` collision bonus).
- **Cinder Lobber** (`Slag Bombardier` — HP 15, Move 3, Armor 1, Init 6, Range 4): Keeps distance and fires arcing *Slag Mortar* shells that splash 3×3 and ignite tar or kegs.
- **Quarry Skirmisher** (`Agile Opportunist` — HP 14, Move 5, Armor 0, Init 9): Fast melee striker with *Vicious Riposte* tuned for Pincer engagements.
- **Shield Warden** (`Ironclad Pikeman` — HP 20, Move 3, Armor 3, Init 5): Chokepoint defender using *Pike Rampart* (`+2` self Armor).
- **Rift Stalker** (`Chasm Ambusher` — HP 16, Move 5, Armor 1, Init 10): High-initiative ambusher whose *Rift Cleave* applies `EXPOSED`.
- **Siege Captain** (`Foundry Commander` — HP 34, Move 4, Armor 3, Init 8, Range 4): Boss unit with *Siege Volley* (3×3 arcing barrage, hazard ignition, and 1-tile knockback) and *Quarry Slam*.

### Handcrafted Campaign Maps (8 × 10×10 Isometric Arenas)
1. **Windmill Ridge** — Terraced Quarry Ridges & Brass Vanes
2. **Basalt Bridge** — Twin Chasm Spans Over Deep Magma
3. **Limestone Steps** — Stepped Quarry Amphitheater & High Perches
4. **Canal Locks** — Flooded Stone Sluices & Bridge Parapets
5. **Cinder Foundry** — Smelting Grates, Tar Channels & Cinder Kegs
6. **Salt Cistern** — Sunken Evaporation Basin & Sniper Perches
7. **Iron Viaduct** — Elevated Arches & Sheer Drop Hazards
8. **Summit Keep** — Citadel Climax Against the Siege Captain

### Environmental & Positional Combos
- **Tar & Cinder Keg Chain Detonations**: Flood-fills connected tar slicks, active fire, ember grates, and kegs into multi-tile chain blasts (`-6` to `-8 BURN!` + 2-turn burning).
- **Knockback & Winch Pull Physics**: Step-by-step displacement resolves wall/obstacle slams (`+4` to `+6 CRASH!`), unit-to-unit impacts, instant `CHASM KO!`, mid-turn ledge drops, keg detonations, and Overwatch triggers.
- **Ledge Drop, Parapet Cover & Pincer**: Elevation modifiers (`LEDGE DROP +15%` hit / `+2` dmg, `LOW LEDGE -15%` hit), directional parapet checks (`PARAPET BLOCK -35%`, `PARAPET WALL -60%`, `MISSED!` feedback), and `PINCER` positioning (`+20%` hit, `+3` dmg) with live tactical attack previews before committing.

## Controls

### Mouse
- **Hover Tile**: Preview movement path, parapet/ledge modifiers, hit chance, expected damage, and knockback/tremor combo callouts.
- **Left Click**: Select/move active unit, execute selected ability on valid target tiles, or click HUD buttons (abilities, Cycle Unit, Undo Move, End Turn, Maps drawer, Restart, Mute).
- **Right Click**: Clear hover target and close the map drawer.

### Keyboard
- `WASD` / `Arrow Keys`: Move tactical cursor across the 10×10 grid.
- `Enter`: Move to hovered tile or execute selected ability on hovered target; advance/replay on Victory/Defeat screens.
- `1` / `2`: Select active unit's first or second ability (or `1`–`8` to jump directly to a map when the map drawer is open or a battle has ended).
- `Tab`: Cycle ready player units.
- `Z`: Undo move before acting.
- `Space`: End active unit's turn (or advance on Victory/Defeat).
- `R`: Restart current map.
- `M`: Toggle synthesized Web Audio SFX mute.
- `P`: Export the current 1280×720 canvas frame as a JPEG image.
- `Esc`: Clear cursor / close map drawer.

## Run it

Generate the deterministic dossier and output directory (Node.js 22.18+):

```sh
MAKEFUN_OUTPUT_DIR=../_out node main.ts
```

To play the static game locally, serve `game/` with any static HTTP server (e.g., `npx serve game` or `python -m http.server -d game 8080`) and open `http://localhost:8080` in a desktop browser.

---

<sub>Entered on [make.fun](https://make.fun/?ref=wwyrgg08&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
