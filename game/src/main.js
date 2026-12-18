// BALLAST game flow: campaign across 12 harbors, duel input, rival turns
// animated play by play, draft after every harbor taken, and frozen shot
// states (?shot=cover|title|win|loss) for the entry screenshots.

import {
  makeDuel, playCard, startTurn, planTurn, cardOf, tiltOf, ballastTarget,
  draftOffer, TURN_CAP,
} from './engine.js';
import { HARBORS, CAPTAIN_BY_ID, playerStartDeck } from './harbors.js';
import { renderAll, cardEl, harborMapSvg, showComboBanner, showToast } from './render.js';
import {
  setMuted, isMuted, soundPlay, soundStrike, soundBroadside, soundBallast,
  soundCombo, soundLeak, soundWin, soundLose, soundDraft,
} from './audio.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || window.__SHOT || null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Storage can throw on opaque origins (headless capture); never let it
// take the whole game down with it.
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* capture context */ } },
};

let campaign = null;
let state = null;
const ui = {
  selectedCard: null, pendingMode: null, busy: false,
  log: '', banter: '', muted: store.get('ballast-muted') === '1',
  onCardClick: (id) => onCardClick(id),
};
setMuted(ui.muted);

function newCampaign() {
  return {
    deck: playerStartDeck(), harborIdx: 0, taken: 0,
    stats: { combos: 0, turns: 0 }, seedBase: (Date.now() % 900000) + 1000,
  };
}

function render() { renderAll(state, campaign, ui); }

function drainEvents() {
  for (const ev of state.events.splice(0)) {
    if (ev.kind === 'combo') {
      campaign.stats.combos++;
      showComboBanner({ name: ev.name, text: ev.text });
      soundCombo();
      ui.log = `Combo ${ev.name} — ${ev.text}`;
    }
    if (ev.kind === 'leak') {
      showToast(ev.side === 'player' ? `Your hull leaks ${ev.amount}!` : `Rival hull leaks ${ev.amount}!`);
      soundLeak();
    }
    if (ev.kind === 'play' && ev.side === 'rival') {
      const c = cardOf(ev.cardId);
      ui.log = `${CAPTAIN_BY_ID.get(state.harbor.captain).name} plays ${c.name}.`;
    }
  }
}

function startHarbor() {
  const harbor = HARBORS[campaign.harborIdx];
  state = makeDuel(harbor, campaign.deck, campaign.seedBase + harbor.n * 104729, campaign.taken);
  ui.selectedCard = null;
  ui.pendingMode = null;
  ui.busy = false;
  ui.banter = CAPTAIN_BY_ID.get(harbor.captain).banter[0];
  ui.log = `Harbor ${harbor.n}: ${harbor.name}. Refit +${campaign.taken} Hull. Sink ${CAPTAIN_BY_ID.get(harbor.captain).name}.`;
  hideOverlay();
  render();
}

function onCardClick(id) {
  if (ui.busy || !state || state.winner) return;
  ui.selectedCard = ui.selectedCard === id ? null : id;
  ui.pendingMode = null;
  renderModeBox();
  render();
}

function renderModeBox() {
  const box = document.getElementById('mode-box');
  box.innerHTML = '';
  if (!ui.pendingMode) return;
  const card = cardOf(ui.pendingMode.cardId);
  for (const [mode, label] of [['level', 'LEVEL MY DECK'], ['push', 'PUSH RIVAL']]) {
    const btn = document.createElement('button');
    btn.className = 'mode-btn';
    btn.textContent = label;
    btn.disabled = !ballastTarget(state, 'player', card, mode);
    btn.addEventListener('click', () => finishPlay(mode));
    box.appendChild(btn);
  }
}

function onLaneClick(lane) {
  if (ui.busy || !state || state.winner || !ui.selectedCard || ui.pendingMode) return;
  const card = cardOf(ui.selectedCard);
  if (card.type === 'Ballast') {
    ui.pendingMode = { cardId: card.id, lane };
    renderModeBox();
    render();
    return;
  }
  finishPlay('level', lane);
}

function finishPlay(mode, lane = ui.pendingMode?.lane) {
  const cardId = ui.pendingMode?.cardId || ui.selectedCard;
  if (!cardId || !lane) return;
  const card = cardOf(cardId);
  ui.selectedCard = null;
  ui.pendingMode = null;
  renderModeBox();
  if (playCard(state, 'player', cardId, lane, mode)) {
    if (card.type === 'Strike') soundStrike();
    else if (card.type === 'Broadside') soundBroadside();
    else if (card.type === 'Ballast') soundBallast();
    else soundPlay();
    ui.log = `You play ${card.name} to ${lane}.`;
  }
  drainEvents();
  render();
  if (state.winner) onDuelEnd();
}

async function onEndTurn() {
  if (ui.busy || !state || state.winner) return;
  ui.busy = true;
  ui.selectedCard = null;
  ui.pendingMode = null;
  renderModeBox();
  render();
  await sleep(300);
  startTurn(state, 'rival');
  drainEvents();
  render();
  if (!state.winner && state.intent) {
    for (const play of state.intent.plays) {
      if (state.winner) break;
      if (playCard(state, 'rival', play.cardId, play.lane, play.mode)) {
        const c = cardOf(play.cardId);
        if (c.type === 'Strike') soundStrike();
        else if (c.type === 'Broadside') soundBroadside();
        else if (c.type === 'Ballast') soundBallast();
        else soundPlay();
      }
      drainEvents();
      render();
      await sleep(560);
    }
  }
  if (state.winner) { onDuelEnd(); return; }
  campaign.stats.turns++;
  state.turn++;
  if (state.turn > TURN_CAP) {
    state.winner = state.player.hull > state.rival.hull ? 'player' : 'rival';
    onDuelEnd();
    return;
  }
  startTurn(state, 'player');
  drainEvents();
  if (state.winner) { onDuelEnd(); return; }
  state.intent = planTurn(state, 'rival');
  ui.banter = CAPTAIN_BY_ID.get(state.harbor.captain).banter[state.turn % 2];
  ui.log = `Turn ${state.turn}. Tilt ${tiltOf(state, 'player')}.`;
  ui.busy = false;
  render();
}

function scoreBreakdown() {
  const hullLeft = Math.max(0, state.player.hull);
  const score = campaign.taken * 100 + campaign.stats.combos * 10 + hullLeft * 2;
  return { hullLeft, score };
}

function onDuelEnd() {
  ui.busy = true;
  render();
  if (state.winner === 'player') {
    soundWin();
    campaign.taken++;
    const best = Math.max(campaign.taken, Number(store.get('ballast-best') || 0));
    store.set('ballast-best', String(best));
    if (campaign.harborIdx >= HARBORS.length - 1) showCampaignWin();
    else showDraft();
  } else {
    soundLose();
    showLoss();
  }
}

function overlay(html) {
  const el = document.getElementById('overlay');
  el.innerHTML = html;
  el.classList.add('show');
}
function hideOverlay() {
  const el = document.getElementById('overlay');
  el.classList.remove('show');
  el.innerHTML = '';
}

function showTitle() {
  const harbor = HARBORS[campaign.harborIdx];
  overlay(`<div class="overlay-panel">
    <div class="game-title">BALLAST</div>
    <div class="game-subtitle">every strike tips the deck toward you — sink your rival before you swamp</div>
    <div class="map-wrap">${harborMapSvg(HARBORS, campaign.taken, harbor.n)}</div>
    <div class="progress-line">96 CARDS · 12 HARBORS · 6 TIDES · 18 COMBOS · 4 CAPTAINS</div>
    <div class="tide-line">Next harbor: <b>${harbor.name}</b> — ${CAPTAIN_BY_ID.get(harbor.captain).name} · Tide: <b>${state.tide.name}</b> — ${state.tide.text}</div>
    <div class="howto">Play cards to your <b>Port</b> or <b>Starboard</b> lane — each card's <b>Weight</b> tips the deck that way.
    At tilt <b>4</b> the low lane <b>soaks</b> shut; at tilt <b>7</b> your Hull <b>leaks</b>.
    <b>Broadsides</b> only fire from the red zone, so power and danger are the same number.
    Watch the rival's <b>intent chip</b>, chain <b>combos</b>, take all <b>12 harbors</b>.</div>
    <button class="big-btn" id="start-btn">${campaign.taken ? `CONTINUE — HARBOR ${harbor.n}/12` : 'SET SAIL'}</button>
  </div>`);
  document.getElementById('start-btn').addEventListener('click', () => { soundPlay(); startHarbor(); });
}

function showDraft() {
  const harbor = HARBORS[campaign.harborIdx];
  const next = HARBORS[campaign.harborIdx + 1];
  const offer = draftOffer(state, campaign.deck);
  overlay(`<div class="overlay-panel">
    <div class="win-banner">HARBOR TAKEN</div>
    <div class="progress-line">${harbor.name} is yours — Harbor ${harbor.n}/12 · next: ${next.name} (${CAPTAIN_BY_ID.get(next.captain).name})</div>
    <div class="game-subtitle">Draft 1 card into your deck (${campaign.deck.length} cards). Refit: +1 Hull from now on.</div>
    <div class="draft-row" id="draft-row"></div>
  </div>`);
  const row = document.getElementById('draft-row');
  for (const id of offer) {
    row.appendChild(cardEl(cardOf(id), {
      tide: state.tide, playable: true,
      onClick: () => {
        campaign.deck.push(id);
        campaign.harborIdx++;
        soundDraft();
        startHarbor();
      },
    }));
  }
}

function showCampaignWin() {
  const { hullLeft, score } = scoreBreakdown();
  overlay(`<div class="overlay-panel">
    <div class="win-banner">THRONE OF TIDES TAKEN</div>
    <div class="game-subtitle">All 12 harbors fly your flag. The sea is level — for now.</div>
    <div class="score-box">
      Harbors taken <b>12/12</b> · Combos played <b>${campaign.stats.combos}</b><br>
      Turns sailed <b>${campaign.stats.turns}</b> · Hull left <b>${hullLeft}</b><br>
      Campaign score <b>${score}</b>
    </div>
    <button class="big-btn" id="again-btn">SAIL AGAIN</button>
  </div>`);
  document.getElementById('again-btn').addEventListener('click', () => { campaign = newCampaign(); showTitle(); });
}

function showLoss() {
  const harbor = HARBORS[campaign.harborIdx];
  const { score } = scoreBreakdown();
  overlay(`<div class="overlay-panel">
    <div class="loss-banner">SWAMPED</div>
    <div class="game-subtitle">${harbor.name} held — Harbor ${harbor.n} keeps its flag.</div>
    <div class="score-box">
      Harbors taken <b>${campaign.taken}/12</b> · Combos played <b>${campaign.stats.combos}</b><br>
      Turns sailed <b>${campaign.stats.turns}</b> · Campaign score <b>${score}</b>
    </div>
    <button class="big-btn" id="retry-btn">REFLOAT &amp; RETRY</button>
  </div>`);
  document.getElementById('retry-btn').addEventListener('click', () => { campaign = newCampaign(); showTitle(); });
}

// ---------- frozen shot states for the entry screenshots ----------
function buildCoverState() {
  campaign = newCampaign();
  campaign.taken = 4;
  campaign.harborIdx = 4;
  campaign.stats = { combos: 5, turns: 23 };
  state = makeDuel(HARBORS[4], campaign.deck, 424242, 4);
  state.turn = 6;
  state.player.hull = 14;
  state.rival.hull = 9;
  state.player.lanes = { port: ['sail-5', 'lantern-10'], starboard: [] };
  state.player.soakedLane = 'port';
  state.player.hand = ['anchor-8', 'sail-4g', 'lantern-11', 'rope-9', 'anchor-3'];
  state.player.rigging = 4;
  state.player.deck = ['anchor-1', 'sail-2', 'rope-3', 'lantern-6', 'anchor-9', 'sail-7', 'rope-2', 'lantern-3', 'anchor-6'];
  state.player.discard = ['rope-1', 'sail-3', 'lantern-2', 'anchor-2'];
  state.rival.lanes = { port: ['rope-5', 'sail-3'], starboard: [] };
  state.rival.hand = ['anchor-11', 'sail-2', 'rope-6', 'lantern-4', 'anchor-9'];
  state.rival.deck = ['sail-4', 'rope-7', 'lantern-10', 'anchor-4'];
  state.intent = planTurn(state, 'rival');
  ui.banter = CAPTAIN_BY_ID.get('aggressor').banter[0];
  ui.log = 'Turn 6. Your Port lane is soaked — level it, or fire the Broadside from the red zone.';
  ui.busy = true;
  render();
}

function buildWinState() {
  buildCoverState();
  state.rival.hull = 0;
  state.player.hull = 11;
  campaign.stats = { combos: 7, turns: 27 };
  render();
  const harbor = HARBORS[4];
  const next = HARBORS[5];
  overlay(`<div class="overlay-panel">
    <div class="win-banner">HARBOR TAKEN</div>
    <div class="progress-line">${harbor.name} is yours — Harbor 5/12 · next: ${next.name} (${CAPTAIN_BY_ID.get(next.captain).name})</div>
    <div class="combo-chip">COMBO: SIGNAL RUN<span class="combo-text">+2 Rigging — fired the winning turn</span></div>
    <div class="game-subtitle">Draft 1 card into your deck (24 cards).</div>
    <div class="draft-row" id="draft-row"></div>
  </div>`);
  const row = document.getElementById('draft-row');
  for (const id of ['lantern-12g', 'anchor-11', 'sail-8g']) {
    row.appendChild(cardEl(cardOf(id), { tide: state.tide }));
  }
}

function buildLossState() {
  campaign = newCampaign();
  campaign.taken = 6;
  campaign.harborIdx = 6;
  campaign.stats = { combos: 9, turns: 41 };
  state = makeDuel(HARBORS[6], campaign.deck, 777001, 6);
  state.turn = 11;
  state.player.hull = 0;
  state.rival.hull = 13;
  state.player.lanes = { port: [], starboard: ['anchor-11', 'sail-5', 'rope-8'] };
  state.player.soakedLane = 'starboard';
  state.player.hand = ['sail-2', 'rope-9', 'lantern-6'];
  state.rival.lanes = { port: ['anchor-4'], starboard: ['lantern-9'] };
  state.rival.hand = ['sail-7', 'anchor-3', 'rope-10', 'lantern-2'];
  state.intent = planTurn(state, 'rival');
  ui.banter = CAPTAIN_BY_ID.get('balancer').banter[1];
  ui.busy = true;
  render();
  showLoss();
}

function initShots() {
  if (SHOT === 'cover') buildCoverState();
  else if (SHOT === 'title') { buildCoverState(); showTitle(); }
  else if (SHOT === 'win') buildWinState();
  else if (SHOT === 'loss') buildLossState();
  else return false;
  return true;
}

// ---------- input wiring ----------
document.getElementById('end-turn').addEventListener('click', onEndTurn);
document.getElementById('lane-port').addEventListener('click', () => onLaneClick('port'));
document.getElementById('lane-starboard').addEventListener('click', () => onLaneClick('starboard'));
document.getElementById('mute-btn').addEventListener('click', () => {
  ui.muted = !ui.muted;
  setMuted(ui.muted);
  store.set('ballast-muted', ui.muted ? '1' : '0');
  if (state) render();
});
document.addEventListener('keydown', (e) => {
  if (!state || SHOT) return;
  const key = e.key.toLowerCase();
  if (key >= '1' && key <= '7') {
    const id = state.player.hand[Number(key) - 1];
    if (id) onCardClick(id);
  } else if (key === 'q') onLaneClick('port');
  else if (key === 'e') onLaneClick('starboard');
  else if (key === 'l' && ui.pendingMode) finishPlay('level');
  else if (key === 'p' && ui.pendingMode) finishPlay('push');
  else if (key === 'enter' || key === ' ') { e.preventDefault(); onEndTurn(); }
  else if (key === 'm') document.getElementById('mute-btn').click();
});

if (!initShots()) {
  campaign = newCampaign();
  state = makeDuel(HARBORS[0], campaign.deck, campaign.seedBase, 0);
  ui.busy = true;
  render();
  showTitle();
}
