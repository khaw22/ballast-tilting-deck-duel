# BALLAST — tilting-deck card duel

[![make.fun](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/c/best-card-game-20261218-0000?utm_source=github&utm_medium=readme)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/khaw22/ballast-tilting-deck-duel/rank.svg)](https://make.fun/c/best-card-game-20261218-0000?utm_source=github&utm_medium=readme)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/khaw22/ballast-tilting-deck-duel/reward.svg)](https://make.fun/c/best-card-game-20261218-0000?utm_source=github&utm_medium=readme)

**BALLAST: every strike tips the deck toward you — sink your rival before you swamp. 96 cards, 12 harbors, 6 tides, 18 combos**

Entry for the make.fun bounty ["Make the best card game"](https://make.fun/c/best-card-game-20261218-0000).

## The dilemma

You duel a rival captain across a ship's deck that physically tilts toward
whoever plays heavier cards. Every card you play to your **Port** or
**Starboard** lane adds its **Weight** to that side of the tilt:

- At tilt **4** the low lane **soaks** shut — its cards are stuck and you draw one fewer card.
- At tilt **7** your Hull **leaks** every turn until you level the deck.
- **Broadsides** (the biggest hits) only fire from the red zone, tilt 4+.

So every turn is one decision: strike now and tip yourself toward the
waterline, or play **Ballast** to level the deck and hand the rival tempo.
The rival's next move is always on the table as an **intent chip** — Lantern
cards reveal the exact card behind it.

## Content (simulation-proved)

- **96 cards** — 4 suits (Anchor, Sail, Lantern, Rope) × 12 ranks × 2 variants
  (plain/gilded), generated from suit templates. Four card types: Strike,
  Ballast (shift a card between lanes — level yours or push the rival's),
  Rig (draw/repair/Rigging), Broadside (red-zone only).
- **18 combos** — 16 ordered suit pairs (first two cards played in a turn)
  plus FULL RIG (three suits in one turn) and GILDED PAIR (two gilded cards).
- **12 harbors** — a 3-act campaign route ending at the Throne of Tides boss.
  Win a harbor, draft 1 of 3 cards, refit +1 Hull, sail on.
- **6 tides** — per-harbor rules (Swell, Glass Calm, Crosswind, Fogbank, Ebb,
  Spring Tide) that move the soak/leak thresholds and card economics.
- **4 rival captains** — Aggressor, Balancer, Hoarder, Trickster, each with a
  distinct planning policy behind the intent chip.

A seeded simulation through the shipped engine proves every number above and
measures the balance: 1,000 duels per captain (greedy reference policy vs
AI) land at 65–85% greedy wins with a 4-turn median duel, zero tilt/hand
invariant violations, zero infinite duels; every harbor is winnable on
sampled seeds; the greedy policy completes all 12 harbors on 10.5% of 200
campaign seeds (it never reads the intent chip — a human does better).

## Play

Open `game/index.html` in a desktop browser (static files, no network).
Mouse: click a card, click a lane; Ballast cards then ask LEVEL or PUSH.
Keys: `1–7` select card, `Q`/`E` lanes, `L`/`P` Ballast mode, `Enter` end
turn, `M` mute.

## Structure

- `game/src/cards.js` — the 96-card generator (suits, types, weights, text)
- `game/src/combos.js` — the 18-combo table and trigger rules
- `game/src/harbors.js` — 6 tides, 4 captains, 12 harbors, deck builders
- `game/src/engine.js` — pure duel logic: tilt, soak, leak, AI planning,
  greedy reference policy, duel/campaign simulation
- `game/src/render.js` — DOM cards, tilt gauge, tilting deck, harbor map
- `game/src/audio.js` — original WebAudio bleeps (no audio files)
- `game/src/main.js` — campaign flow, input, draft, win/loss screens
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to the
  output and writes `dossier.json` with the vendored make.fun library

Run the hand-in locally: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
