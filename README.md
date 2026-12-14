# quarrywatch-basalt-brass

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/chap7labs/quarrywatch-basalt-brass/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/chap7labs/quarrywatch-basalt-brass/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**QUARRYWATCH: Basalt & Brass** is a deterministic, browser-native 1280×720 isometric turn-based tactics game built with vanilla HTML5 Canvas, ES modules, and Web Audio synthesis — zero external network requests and zero build steps.

## Tactical Systems

### Squad Classes (4 Playable Units)
- **Bulwark** (`Heavy Shieldbreacher` — HP 28, Move 4, Armor 3, Init 6): *Shield Bash* (1-tile knockback with +4 wall/chasm collision bonus) and *Iron Brace* (+3 Armor, adjacent cover aura, and 1-tile Overwatch counter).
- **Arbalest** (`High-Ground Marksman` — HP 18, Move 4, Range 5, Init 9): *Pierce Shot* (armor-piercing bolt with +2 high-ground bonus) and *Pinning Bolt* (applies EXPOSED +35% damage taken and sets Overwatch).
- **Sapper** (`Alchemical Demolitionist` — HP 20, Move 4, Range 4, Init 7): *Oil Flask* (coats a 3×3 zone in flammable oil, auto-igniting on ember grates or fire) and *Cinder Bomb* (arcs over cover to ignite oil slicks and cinder kegs in chain explosions).
- **Vanguard** (`Flanker & Hook Duelist` — HP 22, Move 5, Range 2, Init 10): *Halberd Lunge* (2-tile reach with automatic flank crit) and *Winch Hook* (pulls targets 2 tiles into chasms, walls, oil fire, or Overwatch zones).

### Enemy Archetypes (6 Opposing Units)
- **Crag Golem** (`Quarry Juggernaut`): High-armor bruiser with *Quarry Slam* (1-tile knockback).
- **Cinder Lobber** (`Slag Bombardier`): Keeps distance and fires arcing *Slag Mortar* shells that splash 3×3 and ignite hazards.
- **Quarry Skirmisher** (`Ruin Flanker`): Fast melee opportunist with *Vicious Riposte*.
- **Shield Warden** (`Ironclad Pikeman`): Chokepoint defender using *Iron Bulwark* (+2 self Armor).
- **Rift Stalker** (`Chasm Ambusher`): High-initiative flanker whose *Rift Cleave* applies EXPOSED.
- **Siege Captain** (`Foundry Commander`): Boss unit with *Siege Volley* (3×3 barrage, hazard ignition, and knockback) and *Quarry Slam*.

### Handcrafted Campaign Maps (8 × 10×10 Isometric Arenas)
1. **Windmill Ridge** — Terraced Quarry Flanks & Brass Vanes
2. **Basalt Bridge** — Twin Chasm Spans Over Deep Magma
3. **Limestone Steps** — Stepped Quarry Amphitheater & High Perches
4. **Canal Locks** — Flooded Stone Sluices & Bridge Parapets
5. **Cinder Foundry** — Smelting Grates, Oil Channels & Cinder Kegs
6. **Salt Cistern** — Sunken Evaporation Basin & Sniper Perches
7. **Iron Viaduct** — Elevated Arches & Sheer Drop Hazards
8. **Summit Keep** — Citadel Climax Against the Siege Captain

### Environmental & Positional Combos
- **Oil & Cinder Keg Chain Detonations**: Flood-fills connected oil slicks, active fire, ember grates, and kegs into multi-tile chain blasts (`-6` to `-8 BURN!` + 2-turn burning).
- **Knockback & Winch Pull Physics**: Step-by-step displacement resolves wall/obstacle slams (`+4` to `+6 COLLISION`), unit-to-unit crashes, instant `CHASM KO!`, keg detonations, and Overwatch triggers.
- **Elevation, Cover & Flanking**: High-ground advantage, half/full cover sightline checks (`deflected` / `MISSED!` feedback), and flank bonuses with live tactical attack previews before committing.

## Controls

### Mouse
- **Hover Tile**: Preview movement path, cover/elevation modifiers, hit chance, expected damage, and knockback/combo callouts.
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
- `Esc`: Clear cursor / close map drawer.

## Run it

Generate the deterministic dossier and output directory (Node.js 22.18+):

```sh
MAKEFUN_OUTPUT_DIR=../_out node main.ts
```

To play the static game locally, serve `game/` with any static HTTP server (e.g., `npx serve game` or `python -m http.server -d game 8080`) and open `http://localhost:8080` in a desktop browser.

---

<sub>Entered on [make.fun](https://make.fun/?ref=wwyrgg08&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
