// BALLAST card generator: 4 suits x 12 ranks x 2 variants = 96 cards.
// Every card carries a type (Strike, Ballast, Rig, Broadside), a value, a
// Rigging cost and a Weight (1-5). Weight is the heart of the game: a card
// played to a lane adds its Weight to that side of the deck's tilt, so
// striking hard also tips your own deck toward the waterline.

export const SUITS = [
  { id: 'anchor', name: 'Anchor', verb: 'weight control', color: '#e8b34b' },
  { id: 'sail', name: 'Sail', verb: 'tempo and draw', color: '#7fd4c1' },
  { id: 'lantern', name: 'Lantern', verb: 'intent and reveal', color: '#ffb37f' },
  { id: 'rope', name: 'Rope', verb: 'lane binding', color: '#b7a6e8' },
];

const NAMES = {
  anchor: ['Harbor Hook', 'Keel Weight', 'Chain Shot', 'Iron Reef', 'Drag Anchor', 'Ballast Stone',
    'Mooring Line', 'Sunken Bell', 'Tide Anchor', 'Storm Keel', 'Deep Ballast', 'Leviathan Anchor'],
  sail: ['Canvas Snap', 'Trade Wind', 'Running Rig', 'Spinnaker', 'Gust Front', 'Full Canvas',
    'Jib Turn', 'Monsoon Run', 'Sky Sail', 'Tempest Canvas', 'Horizon Sail', 'Cyclone Rig'],
  lantern: ['Harbor Light', 'Signal Flash', 'Fog Lantern', 'Watchfire', 'Beacon Sweep', 'Night Signal',
    'Guiding Flame', 'Storm Lantern', 'Lighthouse Beam', 'Ember Watch', 'Dawn Beacon', 'Sun Lantern'],
  rope: ['Dock Line', 'Bowline', 'Rigging Lash', 'Cargo Net', 'Mooring Knot', 'Sail Lashing',
    'Harbor Line', 'Storm Rope', 'Mast Binding', 'Keel Rope', 'Tide Line', 'Kraken Knot'],
};

export function typeForRank(rank) {
  if (rank <= 5) return 'Strike';
  if (rank <= 8) return 'Ballast';
  if (rank <= 10) return 'Rig';
  return 'Broadside';
}

function baseValue(type, rank) {
  if (type === 'Strike') return rank + 1;
  if (type === 'Ballast') return rank - 3;
  if (type === 'Rig') return rank - 7;
  return rank - 4;
}

function baseCost(type, rank) {
  if (type === 'Strike') return rank <= 2 ? 1 : 2;
  if (type === 'Ballast') return rank <= 7 ? 1 : 2;
  if (type === 'Rig') return rank === 9 ? 1 : 2;
  return 3;
}

function baseWeight(type, rank) {
  if (type === 'Strike') return [1, 1, 2, 2, 3][rank - 1];
  if (type === 'Ballast') return rank === 6 ? 1 : 2;
  if (type === 'Rig') return rank === 9 ? 1 : 2;
  return rank === 11 ? 4 : 5;
}

function cardText(suit, type, value) {
  if (type === 'Strike') {
    if (suit === 'lantern') return `Strike ${value}. Reveals the rival's exact next card.`;
    if (suit === 'rope') return `Strike ${value}. Binds this lane: rival pushes cannot move its cards next turn.`;
    if (suit === 'sail') return `Strike ${value}. Gain 1 Rigging if this tips you toward level.`;
    return `Strike ${value}. +1 damage while your deck is level (tilt 0).`;
  }
  if (type === 'Ballast') {
    if (suit === 'anchor') return `Shift a card of Weight ${value + 1} or less to the other lane.`;
    if (suit === 'rope') return `Shift a card of Weight ${value} or less, even a soaked one.`;
    if (suit === 'lantern') return `Shift a card of Weight ${value} or less. Reveals the rival's exact next card.`;
    return `Shift a card of Weight ${value} or less to the other lane, then draw 1.`;
  }
  if (type === 'Rig') {
    if (suit === 'anchor') return `Repair ${value} Hull.`;
    if (suit === 'sail') return `Draw ${value + 1} cards.`;
    if (suit === 'lantern') return `Draw ${value} cards. Reveals the rival's exact next card.`;
    return `Gain 1 Rigging this turn, draw ${Math.max(1, value - 1)}.`;
  }
  if (suit === 'anchor') return `Broadside ${value}. Red zone only. Also levels your deck.`;
  if (suit === 'sail') return `Broadside ${value}. Red zone only. Draw 1.`;
  if (suit === 'lantern') return `Broadside ${value}. Red zone only. Rival discards a card.`;
  return `Broadside ${value}. Red zone only. Also pushes the rival's deck.`;
}

export function buildCardPool() {
  const pool = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 12; rank++) {
      for (const gilded of [false, true]) {
        const type = typeForRank(rank);
        const value = baseValue(type, rank) + (gilded ? 1 : 0);
        const weight = Math.min(5, baseWeight(type, rank) + (gilded ? 1 : 0));
        pool.push({
          id: `${suit.id}-${rank}${gilded ? 'g' : ''}`,
          suit: suit.id,
          rank,
          gilded,
          type,
          value,
          cost: baseCost(type, rank),
          weight,
          name: (gilded ? 'Gilded ' : '') + NAMES[suit.id][rank - 1],
          text: cardText(suit.id, type, value),
        });
      }
    }
  }
  return pool;
}

export const CARD_POOL = buildCardPool();
export const CARD_BY_ID = new Map(CARD_POOL.map((c) => [c.id, c]));

export function suitName(id) {
  return SUITS.find((s) => s.id === id).name;
}

export function suitColor(id) {
  return SUITS.find((s) => s.id === id).color;
}

export function effectiveWeight(card, tide) {
  let w = card.weight;
  if (tide && tide.id === 'crosswind' && card.suit === 'sail') w += 1;
  return w;
}
