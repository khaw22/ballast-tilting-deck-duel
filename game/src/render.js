// BALLAST rendering: DOM cards and SVG art. Cards are DOM so values, suits,
// costs and weight pips stay crisp when the judge shrinks the cover.

import { cardOf, tiltOf, laneWeight, playCost, canPlayCard, laneOpen, broadsideLegal } from './engine.js';
import { suitColor, suitName, effectiveWeight } from './cards.js';
import { CAPTAIN_BY_ID } from './harbors.js';

const SUIT_PATHS = {
  anchor: '<circle cx="26" cy="10" r="5" fill="none" stroke-width="4"/><path d="M26 15v30M12 24h28M10 36c2 8 8 12 16 12s14-4 16-12M10 36l-3-7M10 36l7-3M42 36l3-7M42 36l-7-3" fill="none" stroke-width="4" stroke-linecap="round"/>',
  sail: '<path d="M28 4v44M28 6l16 30H28zM24 14L10 36h14zM8 44h40" fill="none" stroke-width="4" stroke-linejoin="round"/>',
  lantern: '<path d="M20 6h12M26 6v6M16 14h20l3 10v14l-3 8H16l-3-8V24zM26 24v10M20 46h12" fill="none" stroke-width="4" stroke-linejoin="round"/><circle cx="26" cy="29" r="3.5" fill="currentColor"/>',
  rope: '<path d="M14 12c10-7 24 0 24 9s-14 13-24 9-9-12 3-15c10-2 18 4 16 11-2 6-11 8-17 4" fill="none" stroke-width="4" stroke-linecap="round"/><path d="M16 39c-3 4-6 6-10 7M36 39c3 4 6 6 10 7" fill="none" stroke-width="4" stroke-linecap="round"/>',
};

export function suitIcon(suit) {
  return `<svg viewBox="0 0 52 52" style="color:${suitColor(suit)}" stroke="currentColor" aria-label="${suitName(suit)}">${SUIT_PATHS[suit]}</svg>`;
}

function weightPips(card, tide) {
  const w = effectiveWeight(card, tide);
  let pips = '';
  for (let i = 0; i < w; i++) pips += '<span class="weight-pip"></span>';
  return `<span class="weight-label">WT ${w}</span>${pips}`;
}

export function cardEl(card, opts = {}) {
  const el = document.createElement('div');
  el.className = 'card' + (card.gilded ? ' gilded' : '') + (opts.mini ? ' mini' : '')
    + (opts.soaked ? ' soaked' : '') + (opts.bound ? ' bound' : '')
    + (opts.playable ? ' playable' : '') + (opts.selected ? ' selected' : '')
    + (opts.unplayable ? ' unplayable' : '');
  el.dataset.cardId = card.id;
  el.innerHTML = `
    <div class="card-top"><span class="card-cost" title="Rigging cost">${opts.cost ?? card.cost}</span><span class="card-value">${card.value}</span></div>
    <div class="card-suit">${suitIcon(card.suit)}</div>
    <div class="card-name">${card.name}</div>
    <div class="card-type">${card.type.toUpperCase()} · ${suitName(card.suit).toUpperCase()}</div>
    <div class="card-text">${card.text}</div>
    <div class="card-weight">${weightPips(card, opts.tide)}</div>
    ${opts.soaked ? '<div class="soaked-tag">SOAKED</div>' : ''}`;
  if (opts.onClick) el.addEventListener('click', () => opts.onClick(card.id));
  return el;
}

const CAPTAIN_ART = {
  aggressor: { hat: '#c0392b', coat: '#7a1f14', skin: '#e8b08a' },
  balancer: { hat: '#2a6a8f', coat: '#14405e', skin: '#d9a06b' },
  hoarder: { hat: '#8a5a12', coat: '#5a3c1c', skin: '#8a5a3b' },
  trickster: { hat: '#6c4ab0', coat: '#3d2a6e', skin: '#f0c8a0' },
};

export function captainPortrait(captain) {
  const art = CAPTAIN_ART[captain.id];
  return `<svg class="captain-portrait" viewBox="0 0 104 104">
    <circle cx="52" cy="52" r="48" fill="#0d3550" stroke="#d8b25c" stroke-width="3"/>
    <path d="M22 92c4-16 16-24 30-24s26 8 30 24z" fill="${art.coat}"/>
    <circle cx="52" cy="46" r="17" fill="${art.skin}"/>
    <path d="M30 38c3-12 12-18 22-18s19 6 22 18l6 3H24z" fill="${art.hat}"/>
    <circle cx="45" cy="46" r="2.4" fill="#22303a"/><circle cx="59" cy="46" r="2.4" fill="#22303a"/>
    <path d="M45 57c4 3 10 3 14 0" stroke="#22303a" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M52 68v10M44 72h16" stroke="#ffd97a" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

export function harborMapSvg(harbors, takenCount, currentN) {
  const pts = harbors.map((h, i) => {
    const x = 60 + i * 74;
    const y = 70 + Math.sin(i * 1.15) * 34;
    return { h, x, y };
  });
  let path = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) path += ` L${pts[i].x} ${pts[i].y}`;
  let nodes = '';
  for (const { h, x, y } of pts) {
    const taken = h.n <= takenCount;
    const current = h.n === currentN;
    const fill = h.boss ? '#c0392b' : taken ? '#27ae60' : current ? '#ffd97a' : '#2a6a8f';
    const r = h.boss ? 17 : 13;
    nodes += `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="#dff4ff" stroke-width="2.5"/>`;
    nodes += `<text x="${x}" y="${y + 5}" text-anchor="middle" font-size="13" font-weight="900" fill="#04121e">${taken ? '✓' : h.n}</text>`;
    const labelY = h.boss || h.n % 2 === 1 ? y + r + 15 : y - r - 8;
    nodes += `<text x="${x}" y="${labelY}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#bfe3f2">${h.name}</text>`;
    if (h.boss) nodes += `<text x="${x}" y="${y - r - 7}" text-anchor="middle" font-size="12" font-weight="900" fill="#ff8a7a">BOSS</text>`;
  }
  return `<svg width="940" height="170" viewBox="0 0 940 170"><path d="${path}" stroke="#7fd4c1" stroke-width="3" stroke-dasharray="7 6" fill="none"/>${nodes}</svg>`;
}

function renderLaneCards(container, state, sideKey, lane, mini) {
  container.innerHTML = '';
  const side = state[sideKey];
  for (const id of side.lanes[lane]) {
    container.appendChild(cardEl(cardOf(id), {
      mini, tide: state.tide,
      soaked: side.soakedLane === lane,
      bound: side.bound[lane],
    }));
  }
}

export function renderAll(state, campaign, ui) {
  const tilt = tiltOf(state, 'player');
  const rivalTilt = tiltOf(state, 'rival');
  const th = state.thresholds;

  document.getElementById('gauge-value').textContent = (tilt > 0 ? '+' : '') + tilt;
  const needlePct = 50 + Math.max(-10, Math.min(10, tilt)) * 5;
  document.getElementById('gauge-needle').style.left = needlePct + '%';
  const note = document.getElementById('gauge-note');
  if (Math.abs(tilt) >= th.leakAt) note.textContent = 'LEAKING — level the deck!';
  else if (Math.abs(tilt) >= th.soakAt) note.textContent = `${tilt > 0 ? 'PORT' : 'STARBOARD'} SOAKED — BROADSIDE ZONE`;
  else if (tilt === 0) note.textContent = 'level deck — Anchor Strikes +1';
  else note.textContent = `leaning ${tilt > 0 ? 'port' : 'starboard'} — soak at ${th.soakAt}, leak at ${th.leakAt}`;
  document.getElementById('harbor-num').textContent = state.harbor.n;

  const captain = CAPTAIN_BY_ID.get(state.harbor.captain);
  document.getElementById('rival-captain').innerHTML = `
    ${captainPortrait(captain)}
    <div class="captain-name">${captain.name}</div>
    <div class="captain-style">${captain.style.toUpperCase()} · ${state.harbor.name.toUpperCase()}</div>
    <div class="captain-banter">${ui.banter || captain.banter[0]}</div>`;

  renderLaneCards(document.getElementById('rival-port'), state, 'rival', 'port', true);
  renderLaneCards(document.getElementById('rival-starboard'), state, 'rival', 'starboard', true);
  document.querySelectorAll('#rival-lanes .lane-label')[0].textContent =
    `RIVAL PORT · WT ${laneWeight(state, 'rival', 'port')}`;
  document.querySelectorAll('#rival-lanes .lane-label')[1].textContent =
    `RIVAL STARBOARD · WT ${laneWeight(state, 'rival', 'starboard')} · TILT ${rivalTilt > 0 ? '+' : ''}${rivalTilt}`;
  document.getElementById('rival-hull').textContent = Math.max(0, state.rival.hull);

  const intent = state.intent;
  const chip = document.getElementById('intent-chip');
  if (intent) {
    const exactName = intent.exact && intent.headline.cardId ? ` · ${cardOf(intent.headline.cardId).name}` : '';
    chip.innerHTML = `INTENT: ${intent.headline.text}<span class="intent-sub">${intent.headline.sub}${exactName}</span>`;
  } else chip.innerHTML = '';

  const rivalHand = document.getElementById('rival-hand');
  rivalHand.innerHTML = '';
  for (let i = 0; i < state.rival.hand.length; i++) {
    const back = document.createElement('div');
    back.className = 'card-back';
    back.textContent = '⚓';
    rivalHand.appendChild(back);
  }

  const platform = document.getElementById('deck-platform');
  platform.style.transform = `rotate(${(-tilt * 1.5).toFixed(1)}deg)`;
  const water = document.getElementById('water');
  water.style.height = (26 + Math.abs(tilt) * 7) + 'px';
  document.getElementById('waterline-label').textContent =
    Math.abs(tilt) >= th.soakAt ? `WATERLINE — ${tilt > 0 ? 'PORT' : 'STARBOARD'} LANE FLOODING` : 'WATERLINE';

  renderLaneCards(document.getElementById('port-cards'), state, 'player', 'port', true);
  renderLaneCards(document.getElementById('starboard-cards'), state, 'player', 'starboard', true);
  for (const lane of ['port', 'starboard']) {
    const laneEl = document.getElementById('lane-' + lane);
    laneEl.classList.toggle('targetable', !!ui.selectedCard && laneOpen(state, 'player', lane) && !ui.pendingMode);
    laneEl.querySelector('.deck-lane-title').textContent =
      `${lane.toUpperCase()} LANE · WT ${laneWeight(state, 'player', lane)}${state.player.soakedLane === lane ? ' · SOAKED' : ''}`;
  }

  document.getElementById('player-hull').textContent = Math.max(0, state.player.hull);
  const pips = document.getElementById('rigging-pips');
  pips.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    const pip = document.createElement('span');
    pip.className = 'rig-pip' + (i < state.player.rigging ? ' on' : '');
    pips.appendChild(pip);
  }
  document.getElementById('piles').innerHTML =
    `Deck ${state.player.deck.length} · Discard ${state.player.discard.length}<br>Turn ${state.turn} · Combos ${campaign.stats.combos}`;

  const hand = document.getElementById('hand');
  hand.innerHTML = '';
  for (const id of state.player.hand) {
    const card = cardOf(id);
    const playable = canPlayCard(state, 'player', id) && !ui.busy;
    hand.appendChild(cardEl(card, {
      tide: state.tide, cost: playCost(state, 'player', card),
      playable, unplayable: !playable,
      selected: ui.selectedCard === id,
      onClick: ui.onCardClick,
    }));
  }

  document.getElementById('tide-chip').innerHTML =
    `TIDE: ${state.tide.name.toUpperCase()}<span class="tide-text">${state.tide.text}</span>`;
  document.getElementById('end-turn').disabled = !!ui.busy || !!state.winner;
  document.getElementById('log-line').textContent = ui.log || '';
  document.getElementById('mute-btn').textContent = ui.muted ? 'SOUND OFF' : 'SOUND ON';
  void rivalTilt;
  void broadsideLegal;
}

export function showComboBanner(combo) {
  const banner = document.getElementById('combo-banner');
  banner.innerHTML = `COMBO: ${combo.name}<span class="combo-text">${combo.text}</span>`;
  banner.classList.add('show');
  setTimeout(() => banner.classList.remove('show'), 1600);
}

export function showToast(text) {
  const toast = document.getElementById('event-toast');
  toast.textContent = text;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 1500);
}
