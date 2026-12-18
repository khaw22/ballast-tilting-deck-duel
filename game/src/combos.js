// BALLAST combos: 16 ordered suit pairs + 2 specials = 18 combos.
// A pair combo fires when the first two cards you play in a turn match its
// ordered suits (first played -> second played). Specials fire once per
// turn on top of a pair combo. Every combo is reachable from a legal
// 5-card hand; the simulation script proves all 18.

export const COMBOS = [
  { id: 'anchor-anchor', pair: ['anchor', 'anchor'], name: 'DOUBLE KEEL', text: 'Level your deck, repair 1 Hull.', effects: [{ kind: 'level' }, { kind: 'repair', n: 1 }] },
  { id: 'sail-sail', pair: ['sail', 'sail'], name: 'FULL CANVAS RUN', text: 'Draw 2 cards.', effects: [{ kind: 'draw', n: 2 }] },
  { id: 'lantern-lantern', pair: ['lantern', 'lantern'], name: 'TWIN BEACONS', text: 'Strike 2, draw 1.', effects: [{ kind: 'damage', n: 2 }, { kind: 'draw', n: 1 }] },
  { id: 'rope-rope', pair: ['rope', 'rope'], name: 'DOUBLE BINDING', text: 'Push the rival deck, level yours.', effects: [{ kind: 'push' }, { kind: 'level' }] },
  { id: 'anchor-sail', pair: ['anchor', 'sail'], name: 'KEEL & CANVAS', text: '+1 Rigging, level your deck.', effects: [{ kind: 'rigging', n: 1 }, { kind: 'level' }] },
  { id: 'sail-anchor', pair: ['sail', 'anchor'], name: 'CANVAS & KEEL', text: 'Strike 2, level your deck.', effects: [{ kind: 'damage', n: 2 }, { kind: 'level' }] },
  { id: 'anchor-lantern', pair: ['anchor', 'lantern'], name: 'HARBOR WATCH', text: 'Repair 2 Hull, draw 1.', effects: [{ kind: 'repair', n: 2 }, { kind: 'draw', n: 1 }] },
  { id: 'lantern-anchor', pair: ['lantern', 'anchor'], name: 'BEACON DROP', text: 'Strike 2, draw 1.', effects: [{ kind: 'damage', n: 2 }, { kind: 'draw', n: 1 }] },
  { id: 'anchor-rope', pair: ['anchor', 'rope'], name: 'MOORING SET', text: 'Level your deck, +1 Rigging.', effects: [{ kind: 'level' }, { kind: 'rigging', n: 1 }] },
  { id: 'rope-anchor', pair: ['rope', 'anchor'], name: 'BOUND KEEL', text: 'Push the rival deck, repair 1.', effects: [{ kind: 'push' }, { kind: 'repair', n: 1 }] },
  { id: 'sail-lantern', pair: ['sail', 'lantern'], name: 'WIND & LIGHT', text: 'Draw 1, strike 2.', effects: [{ kind: 'draw', n: 1 }, { kind: 'damage', n: 2 }] },
  { id: 'lantern-sail', pair: ['lantern', 'sail'], name: 'SIGNAL RUN', text: '+2 Rigging.', effects: [{ kind: 'rigging', n: 2 }] },
  { id: 'sail-rope', pair: ['sail', 'rope'], name: 'RIGGED RUN', text: 'Strike 2, push the rival deck.', effects: [{ kind: 'damage', n: 2 }, { kind: 'push' }] },
  { id: 'rope-sail', pair: ['rope', 'sail'], name: 'LASHING GUST', text: 'Draw 1, push the rival deck.', effects: [{ kind: 'draw', n: 1 }, { kind: 'push' }] },
  { id: 'lantern-rope', pair: ['lantern', 'rope'], name: 'LIT RIGGING', text: 'Strike 2, repair 1.', effects: [{ kind: 'damage', n: 2 }, { kind: 'repair', n: 1 }] },
  { id: 'rope-lantern', pair: ['rope', 'lantern'], name: 'KNOTTED LIGHT', text: 'Draw 1, level your deck.', effects: [{ kind: 'draw', n: 1 }, { kind: 'level' }] },
  { id: 'full-rig', special: 'full-rig', name: 'FULL RIG', text: 'Three suits in one turn: strike 2, draw 1.', effects: [{ kind: 'damage', n: 2 }, { kind: 'draw', n: 1 }] },
  { id: 'gilded-pair', special: 'gilded-pair', name: 'GILDED PAIR', text: 'Two gilded cards in one turn: repair 2, +1 Rigging.', effects: [{ kind: 'repair', n: 2 }, { kind: 'rigging', n: 1 }] },
];

export function pairCombo(firstSuit, secondSuit) {
  return COMBOS.find((c) => c.pair && c.pair[0] === firstSuit && c.pair[1] === secondSuit) || null;
}

export function specialCombo(id) {
  return COMBOS.find((c) => c.special === id) || null;
}

// Which combos fire given the cards played so far this turn (in play order)
// and the set of combo ids already fired this turn.
export function combosToFire(playedCards, firedIds) {
  const fire = [];
  if (playedCards.length === 2) {
    const combo = pairCombo(playedCards[0].suit, playedCards[1].suit);
    if (combo && !firedIds.has(combo.id)) fire.push(combo);
  }
  const suits = new Set(playedCards.map((c) => c.suit));
  if (suits.size >= 3) {
    const combo = specialCombo('full-rig');
    if (!firedIds.has(combo.id)) fire.push(combo);
  }
  const gilded = playedCards.filter((c) => c.gilded).length;
  if (gilded >= 2) {
    const combo = specialCombo('gilded-pair');
    if (!firedIds.has(combo.id)) fire.push(combo);
  }
  return fire;
}
