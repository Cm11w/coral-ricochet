# Coral Ricochet — Bank-Shot Reef Defense

A complete one-screen arcade game: you are the reef's guardian turtle, and
the pests are coming in waves. Your pearl shots **ricochet off the arena
walls** — and the game pays for style. Bank-shot kills and point-blank
kills feed the combo multiplier faster than safe kills, grazing enemy
bolts and dashing through pests charges the overdrive nova, and the
Bulwark Clam blocks every head-on shot, so the only way through is a
pearl bounced in behind it.

## Play

Serve the `game/` folder with any static server and open `index.html` in a
desktop browser — no build step, no network, no assets to download.

```sh
node serve.ts        # then open the printed port in Chrome
```

- **WASD / arrow keys** — swim
- **Mouse** — aim; hold to fire (or hold J)
- **Space / Shift / right-click** — dash (untouchable while dashing)
- **E / Q / middle-click** — overdrive nova when the meter is full
- **P / Esc** — pause · **M** — mute · **R** — instant rematch

## What's inside

- 12 hand-built waves, then an endless climb; a boss every fourth wave
  (Reefback Titan, twin Current Eels, the Drowned Bell)
- 6 pest types with readable behaviours: chasers, ranged spitters,
  splitters, shielded bulwarks, telegraphed chargers, and menders that
  heal their allies
- A build-crafting upgrade draft between waves (10 upgrades: damage,
  ricochets, extra pearls, dash, shield, magnet, and more)
- Combo multiplier to x12 that pays for risk, an overdrive meter charged
  by grazes and dash-throughs, extra lives every 25,000 points
- Title screen, pause, and a game-over screen with the final score, run
  statistics, the cause of death, and a local top-5 legends table with
  arcade initials entry
- Synthesized WebAudio sound and music — the game ships no audio files

## Source layout

| File | Job |
| --- | --- |
| `game/src/config.js` | every shared constant: field, weapon, combo, pests, bosses, palette |
| `game/src/random.js` | seeded generator (clock-seeded in play, query-seeded in screenshots) |
| `game/src/input.js` | keyboard and mouse state, polled every simulation step |
| `game/src/audio.js` | WebAudio-synthesized effects and the music loop |
| `game/src/entities.js` | the world: guardian, pests, bullets, bolts, pickups, particles |
| `game/src/combat.js` | hits, the bulwark shield, combo scoring, the overdrive nova |
| `game/src/waves.js` | the twelve-wave table, the spawn director, the upgrade pool |
| `game/src/render.js` | sprites, HUD, and the title / upgrade / pause / game-over screens |
| `game/src/shots.js` | screenshot scenes: the real game played forward by an autopilot |
| `game/src/main.js` | fixed-step loop, screen state machine, legends table |
| `main.ts` | hands the entry in: copies `game/` + `screenshots/`, writes `dossier.json` |
| `serve.ts` | local static server for play-testing |

## Screenshots

`screenshots/` holds four real renders of the game's own code, staged by
`game/src/shots.js` (the `?shot=...&seed=...` scenes listed in
`shots.json`): a
mid-wave fight with score, lives and wave on screen, the between-wave
upgrade draft, the wave-4 boss, and the game-over screen with the final
score and run statistics.

MIT licensed — see `LICENSE`.
