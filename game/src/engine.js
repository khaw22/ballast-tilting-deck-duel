// BALLAST duel engine: pure logic, seeded RNG, no DOM.
// The deck tilts toward the heavier lane. Playing a card adds its Weight to
// that lane; at tilt 4 the low lane soaks (closed, its cards stuck), at
// tilt 7 the Hull leaks every turn. Broadsides only fire from the red zone
// (tilt 4+), so power and danger are the same number. The same engine runs
// the playable game and the balance simulation that proves the title.

import { CARD_BY_ID, CARD_POOL, effectiveWeight } from './cards.js';
import { combosToFire } from './combos.js';
import { CAPTAIN_BY_ID, TIDE_BY_ID, tideThresholds, rivalDeck } from './harbors.js';

export const LANE_CAP = 3;
export const HAND_CAP = 7;
export const TURN_CAP = 60;

export function nextRandom(state) {
  state.rngS = (state.rngS + 0x6d2b79f5) >>> 0;
  let t = state.rngS;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffle(state, ids) {
  const arr = ids.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function makeSide(deckIds, hull) {
  return {
    hull, maxHull: hull,
    deck: deckIds.slice(), hand: [], discard: [],
    lanes: { port: [], starboard: [] },
    rigging: 0, soakedLane: null,
    bound: { port: false, starboard: false },
  };
}

export function makeDuel(harbor, playerDeckIds, seed, playerHullBonus = 0) {
  const tide = TIDE_BY_ID.get(harbor.tide);
  const state = {
    harbor, tide, thresholds: tideThresholds(tide),
    turn: 1, rngS: seed >>> 0,
    player: makeSide(playerDeckIds, 26 + playerHullBonus),
    rival: makeSide(rivalDeck(harbor), 26 + harbor.hullBonus),
    played: { player: [], rival: [] },
    fired: { player: [], rival: [] },
    firstBallast: { player: false, rival: false },
    firstStrike: { player: false, rival: false },
    intent: null, winner: null,
    stats: { combos: 0, broadsides: 0, leaks: 0 },
    events: [], log: [],
  };
  state.player.deck = shuffle(state, state.player.deck);
  state.rival.deck = shuffle(state, state.rival.deck);
  drawCards(state, 'player', 5);
  drawCards(state, 'rival', 6);
  startTurn(state, 'player');
  state.intent = planTurn(state, 'rival');
  return state;
}

export function cardOf(id) { return CARD_BY_ID.get(id); }
export function otherSide(sideKey) { return sideKey === 'player' ? 'rival' : 'player'; }

export function laneWeight(state, sideKey, lane) {
  return state[sideKey].lanes[lane].reduce((sum, id) => sum + effectiveWeight(cardOf(id), state.tide), 0);
}

export function tiltOf(state, sideKey) {
  return laneWeight(state, sideKey, 'port') - laneWeight(state, sideKey, 'starboard');
}

export function riggingMaxFor(turn) {
  return Math.min(5, 3 + Math.floor((turn - 1) / 3));
}

export function leakAmount(state) {
  const base = state.tide.id === 'spring-tide' ? 2 : 1;
  const escalation = state.turn > 20 ? Math.floor((state.turn - 20) / 6) : 0;
  return base + escalation;
}

export function drawCards(state, sideKey, n) {
  const side = state[sideKey];
  for (let i = 0; i < n; i++) {
    if (side.hand.length >= HAND_CAP) return;
    if (side.deck.length === 0) {
      if (side.discard.length === 0) return;
      side.deck = shuffle(state, side.discard);
      side.discard = [];
    }
    side.hand.push(side.deck.pop());
  }
}

export function startTurn(state, sideKey) {
  const side = state[sideKey];
  const tilt = tiltOf(state, sideKey);
  if (Math.abs(tilt) >= state.thresholds.leakAt) {
    const amt = leakAmount(state);
    side.hull -= amt;
    state.stats.leaks++;
    state.events.push({ kind: 'leak', side: sideKey, amount: amt });
    if (side.hull <= 0) { state.winner = otherSide(sideKey); return; }
  }
  side.soakedLane = tilt >= state.thresholds.soakAt ? 'port'
    : tilt <= -state.thresholds.soakAt ? 'starboard' : null;
  side.bound = { port: false, starboard: false };
  const drawTarget = side.soakedLane ? 4 : 5;
  drawCards(state, sideKey, Math.max(0, drawTarget - side.hand.length));
  if (state.tide.id === 'ebb') drawCards(state, sideKey, 1);
  side.rigging = riggingMaxFor(state.turn);
  state.played[sideKey] = [];
  state.fired[sideKey] = [];
  state.firstBallast[sideKey] = false;
  state.firstStrike[sideKey] = false;
}

export function playCost(state, sideKey, card) {
  if (card.type === 'Ballast' && state.tide.id === 'glass-calm' && !state.firstBallast[sideKey]) return 0;
  return card.cost;
}

export function broadsideLegal(state, sideKey) {
  return Math.abs(tiltOf(state, sideKey)) >= state.thresholds.broadsideAt;
}

export function laneOpen(state, sideKey, lane) {
  return state[sideKey].soakedLane !== lane;
}

export function canPlayCard(state, sideKey, cardId) {
  const side = state[sideKey];
  if (!side.hand.includes(cardId)) return false;
  const card = cardOf(cardId);
  if (playCost(state, sideKey, card) > side.rigging) return false;
  if (card.type === 'Broadside' && !broadsideLegal(state, sideKey)) return false;
  return laneOpen(state, sideKey, 'port') || laneOpen(state, sideKey, 'starboard');
}

function ballastAllowance(card) {
  return card.value + (card.suit === 'anchor' ? 1 : 0);
}

function movableCards(state, ownerKey, allowance, ignoreSoak) {
  const side = state[ownerKey];
  const out = [];
  for (const lane of ['port', 'starboard']) {
    if (!ignoreSoak && side.soakedLane === lane) continue;
    for (const id of side.lanes[lane]) {
      if (effectiveWeight(cardOf(id), state.tide) <= allowance) out.push({ id, lane });
    }
  }
  return out;
}

// The card a Ballast shift would move: heaviest movable, deterministic.
export function ballastTarget(state, sideKey, card, mode) {
  const allowance = ballastAllowance(card);
  const ignoreSoak = card.suit === 'rope';
  if (mode === 'level') {
    const tilt = tiltOf(state, sideKey);
    if (tilt === 0) return null;
    const heavyLane = tilt > 0 ? 'port' : 'starboard';
    const cands = movableCards(state, sideKey, allowance, ignoreSoak).filter((c) => c.lane === heavyLane);
    if (!cands.length) return null;
    cands.sort((a, b) => effectiveWeight(cardOf(b.id), state.tide) - effectiveWeight(cardOf(a.id), state.tide));
    return { ...cands[0], owner: sideKey, toLane: heavyLane === 'port' ? 'starboard' : 'port' };
  }
  const foeKey = otherSide(sideKey);
  const foe = state[foeKey];
  const foeTilt = tiltOf(state, foeKey);
  const lightLane = foeTilt > 0 ? 'starboard' : 'port';
  const heavyLane = lightLane === 'port' ? 'starboard' : 'port';
  const cands = movableCards(state, foeKey, allowance, ignoreSoak)
    .filter((c) => c.lane === lightLane && !foe.bound[c.lane]);
  if (!cands.length) return null;
  cands.sort((a, b) => effectiveWeight(cardOf(b.id), state.tide) - effectiveWeight(cardOf(a.id), state.tide));
  return { ...cands[0], owner: foeKey, toLane: heavyLane };
}

function moveLaneCard(state, ownerKey, cardId, toLane) {
  const side = state[ownerKey];
  const fromLane = side.lanes.port.includes(cardId) ? 'port' : 'starboard';
  side.lanes[fromLane] = side.lanes[fromLane].filter((id) => id !== cardId);
  if (side.lanes[toLane].length >= LANE_CAP) side.discard.push(side.lanes[toLane].shift());
  side.lanes[toLane].push(cardId);
  state.events.push({ kind: 'shift', side: ownerKey, cardId, fromLane, toLane });
}

function autoShift(state, sideKey, mode) {
  const allowance = 99;
  const fake = { value: allowance, suit: 'rope' };
  const target = ballastTarget(state, sideKey, fake, mode);
  if (target) moveLaneCard(state, target.owner, target.id, target.toLane);
  return !!target;
}

function applyComboEffects(state, sideKey, combo) {
  const side = state[sideKey];
  const foe = state[otherSide(sideKey)];
  for (const fx of combo.effects) {
    if (fx.kind === 'damage') foe.hull -= fx.n;
    if (fx.kind === 'draw') drawCards(state, sideKey, fx.n);
    if (fx.kind === 'rigging') side.rigging += fx.n;
    if (fx.kind === 'repair') side.hull = Math.min(side.maxHull, side.hull + fx.n);
    if (fx.kind === 'level') autoShift(state, sideKey, 'level');
    if (fx.kind === 'push') autoShift(state, sideKey, 'push');
  }
  state.fired[sideKey].push(combo.id);
  state.stats.combos++;
  state.events.push({ kind: 'combo', side: sideKey, comboId: combo.id, name: combo.name, text: combo.text });
}

function checkWinner(state) {
  if (state.rival.hull <= 0) state.winner = 'player';
  else if (state.player.hull <= 0) state.winner = 'rival';
}

export function playCard(state, sideKey, cardId, lane, mode = 'level') {
  if (state.winner) return false;
  const side = state[sideKey];
  const foeKey = otherSide(sideKey);
  const foe = state[foeKey];
  if (!canPlayCard(state, sideKey, cardId) || !laneOpen(state, sideKey, lane)) return false;
  const card = cardOf(cardId);
  const tiltBefore = tiltOf(state, sideKey);
  side.rigging -= playCost(state, sideKey, card);
  if (card.type === 'Ballast') state.firstBallast[sideKey] = true;
  side.hand = side.hand.filter((id) => id !== cardId);
  if (side.lanes[lane].length >= LANE_CAP) side.discard.push(side.lanes[lane].shift());
  side.lanes[lane].push(cardId);
  state.played[sideKey].push(card);
  state.events.push({ kind: 'play', side: sideKey, cardId, lane });

  if (card.type === 'Strike') {
    let dmg = card.value;
    if (card.suit === 'anchor' && tiltBefore === 0) dmg += 1;
    if (state.tide.id === 'fogbank' && !state.firstStrike[sideKey]) dmg += 2;
    state.firstStrike[sideKey] = true;
    foe.hull -= dmg;
    if (card.suit === 'sail' && Math.abs(tiltOf(state, sideKey)) < Math.abs(tiltBefore)) side.rigging += 1;
    if (card.suit === 'rope') side.bound[lane] = true;
    if (card.suit === 'lantern' && sideKey === 'player' && state.intent) state.intent.exact = true;
  } else if (card.type === 'Ballast') {
    const target = ballastTarget(state, sideKey, card, mode);
    if (target) moveLaneCard(state, target.owner, target.id, target.toLane);
    if (card.suit === 'sail') drawCards(state, sideKey, 1);
    if (card.suit === 'lantern' && sideKey === 'player' && state.intent) state.intent.exact = true;
  } else if (card.type === 'Rig') {
    if (card.suit === 'anchor') side.hull = Math.min(side.maxHull, side.hull + card.value);
    if (card.suit === 'sail') drawCards(state, sideKey, card.value + 1);
    if (card.suit === 'lantern') {
      drawCards(state, sideKey, card.value);
      if (sideKey === 'player' && state.intent) state.intent.exact = true;
    }
    if (card.suit === 'rope') { side.rigging += 1; drawCards(state, sideKey, Math.max(1, card.value - 1)); }
  } else if (card.type === 'Broadside') {
    state.stats.broadsides++;
    let dmg = card.value + (state.tide.id === 'spring-tide' ? 2 : 0);
    foe.hull -= dmg;
    if (card.suit === 'anchor') autoShift(state, sideKey, 'level');
    if (card.suit === 'sail') drawCards(state, sideKey, 1);
    if (card.suit === 'rope') autoShift(state, sideKey, 'push');
    if (card.suit === 'lantern' && foe.hand.length) {
      const idx = Math.floor(nextRandom(state) * foe.hand.length);
      foe.discard.push(foe.hand.splice(idx, 1)[0]);
    }
    if (card.suit === 'lantern' && sideKey === 'player' && state.intent) state.intent.exact = true;
  }

  const firedSet = new Set(state.fired[sideKey]);
  for (const combo of combosToFire(state.played[sideKey], firedSet)) {
    applyComboEffects(state, sideKey, combo);
    firedSet.add(combo.id);
  }
  checkWinner(state);
  return true;
}

function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

function tiltAfter(state, sideKey, card, lane) {
  const w = effectiveWeight(card, state.tide);
  return tiltOf(state, sideKey) + (lane === 'port' ? w : -w);
}

function scorePlay(state, sideKey, card, lane, mode, weights, holdsBroadside) {
  const foeKey = otherSide(sideKey);
  const foe = state[foeKey];
  const tilt = tiltOf(state, sideKey);
  const after = tiltAfter(state, sideKey, card, lane);
  let score = (weights.suitBonus[card.suit] || 0);
  if (card.type === 'Strike') {
    let dmg = card.value + (card.suit === 'anchor' && tilt === 0 ? 1 : 0);
    score += dmg * weights.damage + (dmg >= foe.hull ? 100 : 0);
  } else if (card.type === 'Broadside') {
    const dmg = card.value + (state.tide.id === 'spring-tide' ? 2 : 0);
    if (holdsBroadside && dmg < foe.hull && state[sideKey].hull > 10 && state.turn < 8) return -50;
    score += dmg * weights.damage + (dmg >= foe.hull ? 100 : 0) + 1;
  } else if (card.type === 'Ballast') {
    if (mode === 'level') {
      const urgent = Math.abs(tilt) >= state.thresholds.soakAt ? 3 : Math.abs(tilt) >= 2 ? 1.5 : 0.4;
      score += weights.level * urgent * (ballastTarget(state, sideKey, card, 'level') ? 1 : 0.1);
    } else {
      const foeTilt = Math.abs(tiltOf(state, foeKey));
      const urgent = foeTilt >= state.thresholds.soakAt - 1 ? 3 : 1;
      score += weights.push * urgent * (ballastTarget(state, sideKey, card, 'push') ? 1 : 0.1);
    }
  } else if (card.type === 'Rig') {
    score += weights.rig * (card.value + (state[sideKey].hand.length <= 3 ? 1.5 : 0.5));
    if (card.suit === 'anchor' && state[sideKey].hull <= state[sideKey].maxHull - card.value) score += 1;
  }
  // Lane preference: keep the deck level unless setting up a Broadside.
  const holdsBroadsideCard = state[sideKey].hand.some((id) => cardOf(id).type === 'Broadside');
  if (holdsBroadsideCard && Math.abs(tilt) < state.thresholds.broadsideAt && card.type !== 'Broadside') {
    score -= Math.abs(Math.abs(after) - state.thresholds.broadsideAt) * 0.35;
  } else {
    score -= Math.abs(after) * 0.3;
    if (Math.abs(after) >= state.thresholds.leakAt) score -= 4;
  }
  score -= playCost(state, sideKey, card) * 0.15;
  return score;
}

export function planWithWeights(state, sideKey, weights, holdsBroadside = false) {
  const sim = cloneState(state);
  sim.events = [];
  const plays = [];
  for (let guard = 0; guard < 12; guard++) {
    let best = null;
    for (const cardId of sim[sideKey].hand.slice()) {
      if (!canPlayCard(sim, sideKey, cardId)) continue;
      const card = cardOf(cardId);
      const modes = card.type === 'Ballast' ? ['level', 'push'] : ['level'];
      for (const lane of ['port', 'starboard']) {
        if (!laneOpen(sim, sideKey, lane)) continue;
        for (const mode of modes) {
          const s = scorePlay(sim, sideKey, card, lane, mode, weights, holdsBroadside);
          if (!best || s > best.score) best = { cardId, lane, mode, score: s };
        }
      }
    }
    if (!best || best.score <= 0) break;
    if (!playCard(sim, sideKey, best.cardId, best.lane, best.mode)) break;
    plays.push({ cardId: best.cardId, lane: best.lane, mode: best.mode });
    if (sim.winner) break;
  }
  return { plays, headline: headlineFor(state, sideKey, plays), exact: false };
}

function headlineFor(state, sideKey, plays) {
  if (!plays.length) return { text: 'HOLDS', sub: 'watching the water', cardId: null };
  const cards = plays.map((p) => cardOf(p.cardId));
  const broadside = cards.find((c) => c.type === 'Broadside');
  if (broadside) return { text: `BROADSIDE ${broadside.value}`, sub: state.tide.id === 'spring-tide' ? '+2 spring tide' : 'from the red zone', cardId: broadside.id };
  const strikes = cards.filter((c) => c.type === 'Strike');
  if (strikes.length) {
    const total = strikes.reduce((s, c) => s + c.value, 0);
    return { text: `STRIKE ${total}`, sub: strikes.length > 1 ? `${strikes.length} strikes planned` : 'one strike planned', cardId: strikes[0].id };
  }
  const push = plays.find((p) => p.mode === 'push' && cardOf(p.cardId).type === 'Ballast');
  if (push) return { text: 'BALLAST PUSH', sub: 'tips your deck sideways', cardId: push.cardId };
  const ballast = cards.find((c) => c.type === 'Ballast');
  if (ballast) return { text: 'BALLAST', sub: 'levels the deck', cardId: ballast.id };
  const rig = cards.find((c) => c.type === 'Rig');
  if (rig) return { text: 'RIG', sub: 'draws and repairs', cardId: rig.id };
  return { text: 'HOLDS', sub: 'watching the water', cardId: null };
}

export function planTurn(state, sideKey) {
  const captain = CAPTAIN_BY_ID.get(state.harbor.captain);
  // Plan from the state the rival will actually act in: clone, run its
  // start-of-turn (leak, soak, draw, Rigging reset) on the clone, then plan.
  // Planning against the pre-turn state would see Rigging 0 and plan nothing.
  const sim = cloneState(state);
  sim.events = [];
  startTurn(sim, sideKey);
  if (sim.winner) return { plays: [], headline: headlineFor(sim, sideKey, []), exact: false };
  return planWithWeights(sim, sideKey, captain.weights, !!captain.holdsBroadside);
}

export const GREEDY_WEIGHTS = { damage: 1.3, level: 1.8, push: 1.4, rig: 1.1, suitBonus: {} };

export function greedyPlan(state, sideKey) {
  return planWithWeights(state, sideKey, GREEDY_WEIGHTS, false);
}

export function executePlan(state, sideKey, plan) {
  if (!plan) return;
  for (const play of plan.plays) {
    if (state.winner) return;
    playCard(state, sideKey, play.cardId, play.lane, play.mode);
  }
}

export function rivalTurn(state) {
  startTurn(state, 'rival');
  if (state.winner) return;
  executePlan(state, 'rival', state.intent);
  if (state.winner) return;
  state.turn++;
  if (state.turn > TURN_CAP) {
    state.winner = state.player.hull > state.rival.hull ? 'player' : 'rival';
    return;
  }
  startTurn(state, 'player');
  if (!state.winner) state.intent = planTurn(state, 'rival');
}

export function simulateDuel(harbor, playerDeckIds, seed, playerHullBonus = 0) {
  const state = makeDuel(harbor, playerDeckIds, seed, playerHullBonus);
  let violations = 0;
  let maxAbsTilt = 0;
  const checkInvariants = () => {
    for (const key of ['player', 'rival']) {
      const side = state[key];
      if (side.lanes.port.length > LANE_CAP || side.lanes.starboard.length > LANE_CAP) violations++;
      if (side.hand.length > HAND_CAP) violations++;
      if (side.rigging < 0) violations++;
      const recomputed = laneWeight(state, key, 'port') - laneWeight(state, key, 'starboard');
      if (recomputed !== tiltOf(state, key)) violations++;
      maxAbsTilt = Math.max(maxAbsTilt, Math.abs(recomputed));
    }
  };
  while (!state.winner) {
    checkInvariants();
    executePlan(state, 'player', greedyPlan(state, 'player'));
    if (state.winner) break;
    rivalTurn(state);
    if (state.turn > TURN_CAP + 2) break;
  }
  checkInvariants();
  return {
    winner: state.winner,
    turns: Math.min(state.turn, TURN_CAP),
    combos: state.stats.combos,
    violations,
    maxAbsTilt,
    playerHull: state.player.hull,
    rivalHull: state.rival.hull,
  };
}

export function draftOffer(state, deckIds) {
  const pool = CARD_POOL.map((c) => c.id);
  const offer = [];
  const used = new Set();
  while (offer.length < 3) {
    const id = pool[Math.floor(nextRandom(state) * pool.length)];
    if (!used.has(id)) { used.add(id); offer.push(id); }
  }
  return offer;
}

export function greedyDraftPick(offer) {
  let best = offer[0];
  let bestScore = -1;
  for (const id of offer) {
    const c = cardOf(id);
    const typeBonus = c.type === 'Broadside' ? 2.5 : c.type === 'Ballast' ? 1.5 : c.type === 'Rig' ? 1 : 0.5;
    const score = c.value / c.cost + typeBonus + (c.gilded ? 0.5 : 0);
    if (score > bestScore) { bestScore = score; best = id; }
  }
  return best;
}

export function simulateCampaign(seed, startDeckIds, harbors) {
  const rngState = { rngS: (seed ^ 0x9e3779b9) >>> 0 };
  let deck = startDeckIds.slice();
  let taken = 0;
  for (const harbor of harbors) {
    // Refit: each harbor taken adds +1 Hull for the rest of the campaign.
    const result = simulateDuel(harbor, deck, (seed + harbor.n * 7919) >>> 0, taken);
    if (result.winner !== 'player') return { taken, won: false, deckSize: deck.length };
    taken++;
    if (harbor.n < harbors.length) {
      deck = deck.concat([greedyDraftPick(draftOffer(rngState, deck))]);
    }
  }
  return { taken, won: taken === harbors.length, deckSize: deck.length };
}
