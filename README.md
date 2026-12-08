# Meadowlight Cup — Make the best soccer game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Max-code7997/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Max-code7997/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A 2D canvas 5-a-side soccer game, built for make.fun's
`best-soccer-game-20261207-1600` competition ($100, free entry).
You are the **Harbor Blues** against the AI **Ember Reds** in a
two-minute match.

## Play

Serve it and open http://localhost:8080:

```
node serve.ts
```

- **WASD / arrow keys** — move the controlled player (white ring)
- **Shift** — sprint (drains the stamina bar under your player)
- **Space** — shoot, **X** — pass
- **Tab** — switch player, **click** — run to that spot
- **Enter** — kick off, **P** — pause, **R** — restart, **M** — mute

Sound is synthesised in code (kick thump, whistle, goal cheer) — no
audio files, no network requests, no libraries.

## What's in it

- A marked pitch (stripes, halfway line, centre circle, penalty boxes
  and arcs, six-yard boxes, penalty spots, corner arcs), two goals with
  nets, two teams of five with shirt numbers (keepers wear a sash)
- A ball with friction, rising shots and a shadow; a scoreboard
  (HAR–EMB) and a clock counting down from 2:00
- Passing with receivers running onto the ball, pressing and tackles
  that win possession outright, keepers that dive at a shot's crossing
  point, rush a close carrier and parry upfield
- A crowd that jumps when a goal goes in, goal celebrations, kick-off
  resets, and a full-time screen with the result and match stats
  (shots, possession, saves)

## Files

- `game/` — the game: `index.html` plus `src/` (one job per file:
  `config`, `random`, `world`, `input`, `audio`, `render`, `shots`,
  `main`)
- `screenshots/` — four staged renders (play / start / goal / end)
- `main.ts` — the hand-in program: copies the game and screenshots to
  `/output` and writes `dossier.json` (run it with
  `MAKEFUN_OUTPUT_DIR=out node main.ts`)
- `serve.ts` — a tiny static server for local play
- `vendor/makefun-game.ts` — make.fun's dossier library, as shipped
  in the kit
- `shots.json` — the four staged scenes and their seeds

## License

MIT — see `LICENSE`.
