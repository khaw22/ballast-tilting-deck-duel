// BALLAST campaign data: 6 tides, 4 rival captains, 12 harbors.
// Each harbor pairs a captain personality with a tide rule; rival Hull and
// deck quality climb by act. The harbor route is a graph the simulation
// proves fully reachable, final harbor included.

import { CARD_BY_ID } from './cards.js';

export const TIDES = [
  { id: 'swell', name: 'Swell', text: 'Soak at tilt 3, leak at tilt 6. The water comes early.' },
  { id: 'glass-calm', name: 'Glass Calm', text: 'Your first Ballast card each turn is free.' },
  { id: 'crosswind', name: 'Crosswind', text: 'Sail cards weigh +1. Canvas catches more than wind.' },
  { id: 'fogbank', name: 'Fogbank', text: 'Your first Strike each turn hits +2 from the fog.' },
  { id: 'ebb', name: 'Ebb', text: 'Draw 1 extra card each turn. Broadsides need tilt 5.' },
  { id: 'spring-tide', name: 'Spring Tide', text: 'Leaks take 2 Hull. Broadsides hit +2.' },
];

export const TIDE_BY_ID = new Map(TIDES.map((t) => [t.id, t]));

export function tideThresholds(tide) {
  const th = { soakAt: 4, leakAt: 7, broadsideAt: 4 };
  if (tide.id === 'swell') { th.soakAt = 3; th.leakAt = 6; }
  if (tide.id === 'ebb') th.broadsideAt = 5;
  return th;
}

export const CAPTAINS = [
  {
    id: 'aggressor', name: 'Captain Mara Vane', style: 'Aggressor',
    text: 'Strikes early, trusts the leak to finish the job.',
    banter: ['"Feel that? That is your deck going down."', '"I strike first. The sea does the rest."'],
    weights: { damage: 1.8, level: 0.3, push: 0.6, rig: 0.6, suitBonus: {} },
  },
  {
    id: 'balancer', name: 'Captain Ilya Sorin', style: 'Balancer',
    text: 'Mirrors your tilt and never lets his own deck lean.',
    banter: ['"A level deck outlives a loud one."', '"I ballast. You flood. Simple."'],
    weights: { damage: 1.25, level: 2.0, push: 1.1, rig: 1.0, suitBonus: { anchor: 0.4 } },
  },
  {
    id: 'hoarder', name: 'Captain Bram Okoro', style: 'Hoarder',
    text: 'Saves Broadsides until your Hull is already cracked.',
    banter: ['"Not yet. My broadside is patient."', '"You will hear it when it matters."'],
    weights: { damage: 1.05, level: 0.9, push: 0.8, rig: 1.6, suitBonus: {} },
    holdsBroadside: true,
  },
  {
    id: 'trickster', name: 'Captain Yuna Park', style: 'Trickster',
    text: 'Pushes your deck sideways and reads your hand like weather.',
    banter: ['"Lovely tilt. Shame about the water."', '"I do not sink ships. I tip them."'],
    weights: { damage: 1.15, level: 0.8, push: 2.2, rig: 1.0, suitBonus: { lantern: 0.5, rope: 0.5 } },
  },
];

export const CAPTAIN_BY_ID = new Map(CAPTAINS.map((c) => [c.id, c]));

export const HARBORS = [
  { n: 1, name: 'Brinehaven', act: 1, captain: 'balancer', tide: 'glass-calm', hullBonus: 0 },
  { n: 2, name: "Gull's Rest", act: 1, captain: 'aggressor', tide: 'crosswind', hullBonus: 0 },
  { n: 3, name: 'Saltmarsh Quay', act: 1, captain: 'trickster', tide: 'fogbank', hullBonus: 1 },
  { n: 4, name: 'Ember Anchorage', act: 1, captain: 'hoarder', tide: 'swell', hullBonus: 2 },
  { n: 5, name: 'Coral Steps', act: 2, captain: 'aggressor', tide: 'spring-tide', hullBonus: 3 },
  { n: 6, name: 'Lantern Deep', act: 2, captain: 'trickster', tide: 'glass-calm', hullBonus: 4 },
  { n: 7, name: 'The Wreckline', act: 2, captain: 'balancer', tide: 'ebb', hullBonus: 4 },
  { n: 8, name: 'Stormglass Bay', act: 2, captain: 'hoarder', tide: 'crosswind', hullBonus: 5 },
  { n: 9, name: "Kraken's Door", act: 3, captain: 'aggressor', tide: 'swell', hullBonus: 6 },
  { n: 10, name: 'The Drowned Court', act: 3, captain: 'trickster', tide: 'spring-tide', hullBonus: 7 },
  { n: 11, name: 'Leviathan Reach', act: 3, captain: 'balancer', tide: 'fogbank', hullBonus: 8 },
  { n: 12, name: 'Throne of Tides', act: 3, captain: 'hoarder', tide: 'spring-tide', hullBonus: 12, boss: true },
];

export function harborEdges() {
  const edges = [];
  for (let i = 0; i < HARBORS.length - 1; i++) edges.push([HARBORS[i].n, HARBORS[i + 1].n]);
  return edges;
}

function deckFromRanks(ranks, gildedRanks) {
  const ids = [];
  for (const suit of ['anchor', 'sail', 'lantern', 'rope']) {
    for (const rank of ranks) {
      ids.push(`${suit}-${rank}${gildedRanks.includes(rank) ? 'g' : ''}`);
    }
  }
  return ids;
}

export function playerStartDeck() {
  return deckFromRanks([1, 2, 3, 6, 9], []);
}

export function rivalDeck(harbor) {
  if (harbor.act === 1) return deckFromRanks([1, 2, 3, 6, 9], []);
  if (harbor.act === 2) return deckFromRanks([2, 3, 4, 7, 10], [10]);
  return deckFromRanks([3, 4, 5, 8, 11], [5, 11]);
}

export function cardOf(id) {
  return CARD_BY_ID.get(id);
}
