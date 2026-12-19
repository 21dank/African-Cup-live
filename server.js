// African Country Car Race - Express + WebSocket + TikTok Live gift bridge
import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(__dirname, 'config.json');
const SCORES_PATH = path.join(__dirname, 'scores.json');
const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
const countries = config.countries;
const tuning = Object.assign({ baseSpeed: 22, boostPerCoin: 14, boostDurationMs: 2600, chatNudge: 45, chatCooldownMs: 8000, heatCelebrationMs: 3000, demoMode: true }, config.tuning);
const PORT = Number(process.env.PORT) || 3000;

// ---------- scores ----------
let scores = {};
for (const c of countries) scores[c.id] = 0;
try { const s = JSON.parse(fs.readFileSync(SCORES_PATH, 'utf8')); for (const c of countries) if (Number.isFinite(s[c.id])) scores[c.id] = s[c.id]; } catch {}
let saveTimer = null;
function saveScores() { clearTimeout(saveTimer); saveTimer = setTimeout(() => fs.writeFile(SCORES_PATH, JSON.stringify(scores, null, 2), () => {}), 300); }

// ---------- state ----------
const state = {
  demoMode: process.env.TIKTOK_USERNAME ? false : !!tuning.demoMode,
  tiktok: { status: 'disconnected', username: null, roomId: null, error: null },
};
const teamByUser = new Map();      // uniqueId -> countryId (chat binding)
const lastChatNudge = new Map();   // uniqueId -> timestamp
const streakSeen = new Map();      // uniqueId|giftId -> last repeatCount
const eventLog = [];               // recent events for host panel
let stats = { gifts: 0, chats: 0, boosts: 0 };

// ---------- helpers ----------
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const countryById = (id) => countries.find((c) => c.id === id);
const TIERS = (tuning.tiers && tuning.tiers.length ? tuning.tiers : [{ name: '', minCoins: 1 }, { name: 'SUPER', minCoins: 5 }, { name: 'MEGA', minCoins: 30 }, { name: 'HYPER', minCoins: 100 }]).slice().sort((a, b) => a.minCoins - b.minCoins);
function tierFor(coins) { let t = TIERS[0]; for (const x of TIERS) if (coins >= x.minCoins) t = x; return t; }

// gift name -> country (case-insensitive, tolerant of punctuation)
const giftMap = new Map();
for (const c of countries) if (c.giftName) giftMap.set(norm(c.giftName), c.id);
function countryForGift(giftName) {
  const n = norm(giftName);
  if (!n) return null;
  if (giftMap.has(n)) return giftMap.get(n);
  // tolerate small naming variations like "Rose " / "Finger Heart x"
  for (const [g, id] of giftMap) if (n === g + ' gift') return id;
  return null;
}

// chat text -> country (word-boundary match on name/aliases)
const aliasList = [];
for (const c of countries) {
  const set = new Set([c.name, ...(c.aliases || [])].map(norm).filter(Boolean));
  for (const a of set) aliasList.push({ alias: a, id: c.id });
}
aliasList.sort((a, b) => b.alias.length - a.alias.length);
function countryFromChat(text) {
  const t = ' ' + norm(text) + ' ';
  const raw = ' ' + String(text || '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  for (const { alias, id } of aliasList) {
    if (/^\d+$/.test(alias)) { // phone codes: match digits in original text
      if ((' ' + String(text || '').replace(/[^\d]+/g, ' ') + ' ').includes(' ' + alias + ' ')) return id;
      continue;
    }
    if (t.includes(' ' + alias + ' ') || raw.includes(' ' + alias + ' ')) return id;
  }
  return null;
}

// ---------- http + ws ----------
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.get('/config.json', (_req, res) => res.json(publicConfig()));
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

function publicConfig() { return { title: config.title || 'AFRICA CUP LIVE', countries, tuning }; }
function broadcast(msg) {
  const data = JSON.stringify(msg);
  for (const ws of wss.clients) if (ws.readyState === WebSocket.OPEN) ws.send(data);
}
function statusPayload() {
  return { type: 'status', demoMode: state.demoMode, tiktok: state.tiktok, scores, stats, clients: [...wss.clients].filter((w) => w.readyState === WebSocket.OPEN).length };
}
function logEvent(entry) {
  const e = { time: new Date().toISOString(), ...entry };
  eventLog.push(e); if (eventLog.length > 200) eventLog.shift();
  broadcast({ type: 'log', entry: e });
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'hello', config: publicConfig(), scores, status: statusPayload() }));
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(String(raw)); } catch { return; }
    if (m && m.type === 'win' && countryById(m.countryId)) {
      scores[m.countryId] = (scores[m.countryId] || 0) + 1;
      saveScores();
      const c = countryById(m.countryId);
      logEvent({ kind: 'win', text: c.name + ' wins the heat! (' + scores[m.countryId] + ' wins)' });
      broadcast({ type: 'scores', scores });
    }
  });
});

function emitBoost({ countryId, coins, repeatCount = 1, giftName = '', sender = '', source = 'gift', targetedBy = '' }) {
  const c = countryById(countryId); if (!c) return null;
  coins = Math.max(1, Math.round(Number(coins) || 1));
  const multiplier = coins;
  const tier = tierFor(coins);
  const msg = { type: 'boost', countryId, coins, repeatCount, multiplier, tier: tier.name || 'BOOST', giftName, sender, source, targetedBy, at: Date.now() };
  stats.boosts++;
  if (source === 'gift') stats.gifts++;
  broadcast(msg);
  logEvent({ kind: source, text: (tier.name ? '[' + tier.name + '] ' : '') + (sender ? '@' + sender + ' ' : '') + (source === 'chat' ? 'typed ' + c.name : 'sent ' + (giftName || 'gift') + (repeatCount > 1 ? ' x' + repeatCount : '') + ' (' + coins + ' coin' + (coins > 1 ? 's' : '') + ')') + ' -> ' + c.name + (targetedBy ? ' [' + targetedBy + ']' : ''), countryId });
  return msg;
}

// ---------- gift / chat processing (shared by TikTok + test endpoints + TikFinity is client side) ----------
function handleChat({ uniqueId, comment, nickname }) {
  stats.chats++;
  const cid = countryFromChat(comment);
  if (!cid) return;
  const prev = teamByUser.get(uniqueId);
  teamByUser.set(uniqueId, cid);
  if (prev !== cid) logEvent({ kind: 'join', text: '@' + (nickname || uniqueId) + ' joined team ' + countryById(cid).name, countryId: cid });
  const now = Date.now();
  if (now - (lastChatNudge.get(uniqueId) || 0) < tuning.chatCooldownMs) return;
  lastChatNudge.set(uniqueId, now);
  emitBoost({ countryId: cid, coins: 1, repeatCount: 1, giftName: 'Chat', sender: nickname || uniqueId, source: 'chat' });
}

function handleGift(g) {
  // g: { uniqueId, nickname, giftId, giftName, giftType, repeatCount, repeatEnd, diamondCount }
  const streakable = Number(g.giftType) === 1;
  const rc = Math.max(1, Number(g.repeatCount) || 1);
  let count = rc;
  if (streakable) {
    const key = g.uniqueId + '|' + g.giftId;
    const last = streakSeen.get(key) || 0;
    count = rc - last;               // only the new gifts since the last event of this streak
    if (Number(g.repeatEnd) === 1 || g.repeatEnd === true) streakSeen.delete(key);
    else streakSeen.set(key, Math.max(last, rc));
    if (count <= 0) return;          // duplicate / already counted
  }
  const diamonds = Math.max(1, Number(g.diamondCount) || 1);
  const coins = diamonds * count;
  let cid = countryForGift(g.giftName);
  let targetedBy = 'gift mapping';
  if (!cid) {
    cid = teamByUser.get(g.uniqueId);
    targetedBy = 'chat team';
  }
  if (!cid) {
    stats.gifts++;
    logEvent({ kind: 'ignored', text: '@' + (g.nickname || g.uniqueId) + ' sent ' + (g.giftName || 'gift #' + g.giftId) + ' - no country mapped and viewer has not picked a team in chat' });
    return;
  }
  emitBoost({ countryId: cid, coins, repeatCount: count, giftName: g.giftName || 'Gift', sender: g.nickname || g.uniqueId, source: 'gift', targetedBy });
}

// ---------- demo simulator ----------
const demoNames = ['kofi_237', 'naija_queen', 'tchadien235', 'brazza_cg', 'libreville_ga', 'malabo_gq', 'leopards_cd', 'benin_boy', 'tg_queen', 'ama.gh', 'abidjan.boy', 'dakar_sn', 'nairobi_ke', 'jozi_za', 'kampala_ug', 'kigali_rw', 'GiftQueen', 'MrSpeed', 'africa_unite'];
const demoBigGifts = [['Lion', 299], ['Galaxy', 1000], ['TikTok Universe', 44999 % 1000 + 500], ['Drama Queen', 5000], ['Money Gun', 500]];
let demoTimer = null;
let demoCount = 0;
function demoTick() {
  demoTimer = null;
  if (!state.demoMode) return;
  demoCount++;
  // mostly the default 12 (Cameroon + neighbours), sometimes any of the other 42 African countries
  const pool = Math.random() < 0.22 ? countries.slice(12) : countries.slice(0, 12);
  const c = pool[Math.floor(Math.random() * pool.length)];
  const sender = demoNames[Math.floor(Math.random() * demoNames.length)];
  const roll = Math.random();
  if (roll < 0.16) {
    handleChat({ uniqueId: sender, nickname: sender, comment: Math.random() < 0.5 ? c.name : c.aliases[Math.floor(Math.random() * c.aliases.length)] });
  } else {
    let repeat = 1, diamonds = 1, giftName = c.giftName || 'Rose';
    const tierRoll = demoCount % 6; // guarantee tier variety on a regular cycle
    if (tierRoll === 2) { diamonds = 5; giftName = c.giftName || 'Perfume'; }            // SUPER (5 coins)
    else if (tierRoll === 4) { diamonds = 1; repeat = 30; }                               // MEGA (30 x 1-coin streak)
    else if (tierRoll === 0 && demoCount > 0) { const g = demoBigGifts[Math.floor(Math.random() * demoBigGifts.length)]; giftName = g[0]; diamonds = g[1]; } // HYPER (100+)
    else if (roll > 0.8) { repeat = 2 + Math.floor(Math.random() * 3); }
    const mapped = countryForGift(giftName);
    if (!mapped) {
      teamByUser.set(sender, c.id);
      emitBoost({ countryId: c.id, coins: diamonds * repeat, repeatCount: repeat, giftName, sender, source: 'demo', targetedBy: 'chat team' });
    } else if (!c.giftName) {
      // non-default country: viewer picked it in chat, so its gift boosts that country
      teamByUser.set(sender, c.id);
      emitBoost({ countryId: c.id, coins: diamonds * repeat, repeatCount: repeat, giftName, sender, source: 'demo', targetedBy: 'chat team' });
    } else {
      emitBoost({ countryId: mapped, coins: diamonds * repeat, repeatCount: repeat, giftName, sender, source: 'demo', targetedBy: 'gift mapping' });
    }
  }
  demoTimer = setTimeout(demoTick, 600 + Math.random() * 1200);
}
function setDemo(on) {
  state.demoMode = !!on;
  if (state.demoMode && !demoTimer) demoTimer = setTimeout(demoTick, 500);
  if (!state.demoMode && demoTimer) { clearTimeout(demoTimer); demoTimer = null; }
  broadcast(statusPayload());
}

// ---------- TikTok Live connection ----------
let tiktokLib = null;
let connection = null;
let manualDisconnect = false;
let reconnectTimer = null;

async function loadTikTokLib() {
  if (!tiktokLib) tiktokLib = await import('tiktok-live-connector');
  return tiktokLib;
}

function setTikTok(patch) { Object.assign(state.tiktok, patch); broadcast(statusPayload()); }

async function connectTikTok(username, apiKey) {
  username = String(username || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?tiktok\.com\/@/i, '').replace(/\/live.*$/i, '');
  if (!username) throw new Error('Please enter a TikTok username.');
  await disconnectTikTok(true);
  manualDisconnect = false;
  const { TikTokLiveConnection, WebcastEvent, ControlEvent } = await loadTikTokLib();
  const key = apiKey || process.env.EULER_API_KEY || undefined;
  const opts = { enableExtendedGiftInfo: true, processInitialData: false };
  if (key) opts.apiKey = key; // v2 option name (older docs called it signApiKey)
  const conn = new TikTokLiveConnection(username, opts);
  connection = conn;
  setTikTok({ status: 'connecting', username, error: null, roomId: null });
  logEvent({ kind: 'system', text: 'Connecting to TikTok Live @' + username + ' ...' });

  conn.on(WebcastEvent.CHAT, (d) => {
    try {
      const u = d.user || {};
      handleChat({ uniqueId: u.displayId || u.id || 'unknown', nickname: u.nickname || u.displayId, comment: d.content || '' });
    } catch (e) { console.error('chat handler', e); }
  });
  conn.on(WebcastEvent.GIFT, (d) => {
    try {
      const u = d.user || {};
      const info = d.extendedGiftInfo || {};
      const gift = d.gift || {};
      handleGift({
        uniqueId: u.displayId || u.id || 'unknown',
        nickname: u.nickname || u.displayId,
        giftId: d.giftId,
        giftName: info.name || gift.name || '',
        giftType: info.type ?? gift.type ?? 0,
        diamondCount: info.diamond_count ?? info.diamondCount ?? gift.diamondCount ?? 1,
        repeatCount: d.repeatCount,
        repeatEnd: d.repeatEnd,
      });
    } catch (e) { console.error('gift handler', e); }
  });
  conn.on(WebcastEvent.STREAM_END, () => {
    logEvent({ kind: 'system', text: 'The TikTok LIVE ended.' });
    setTikTok({ status: 'ended' });
  });
  conn.on(ControlEvent.DISCONNECTED, () => {
    if (connection !== conn) return;
    if (manualDisconnect) return;
    setTikTok({ status: 'disconnected' });
    logEvent({ kind: 'system', text: 'Disconnected from TikTok Live. Retrying in 15s...' });
    scheduleReconnect(username, key);
  });
  conn.on(ControlEvent.ERROR, (e) => {
    const msg = e?.exception?.message || e?.info || e?.message || String(e);
    console.error('TikTok error:', msg);
  });

  try {
    const st = await conn.connect();
    setTikTok({ status: 'connected', roomId: st?.roomId || null, error: null });
    logEvent({ kind: 'system', text: 'Connected to TikTok Live @' + username + ' (room ' + (st?.roomId || '?') + '). Gifts now boost the cars!' });
    if (state.demoMode) setDemo(false);
    return state.tiktok;
  } catch (e) {
    const msg = e?.message || String(e);
    if (connection === conn) connection = null;
    setTikTok({ status: 'error', error: msg });
    logEvent({ kind: 'error', text: 'Could not connect to @' + username + ': ' + msg });
    throw new Error(msg);
  }
}
function scheduleReconnect(username, key) {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => { if (!manualDisconnect) connectTikTok(username, key).catch(() => scheduleReconnect(username, key)); }, 15000);
}
async function disconnectTikTok(silent = false) {
  manualDisconnect = true;
  clearTimeout(reconnectTimer);
  const conn = connection; connection = null;
  if (conn) { try { await conn.disconnect(); } catch {} }
  streakSeen.clear();
  if (!silent) { setTikTok({ status: 'disconnected', roomId: null }); logEvent({ kind: 'system', text: 'Disconnected from TikTok Live.' }); }
}

// ---------- REST API for host panel ----------
app.get('/api/status', (_req, res) => res.json({ ...statusPayload(), teams: teamByUser.size, log: eventLog.slice(-60), config: publicConfig() }));
app.get('/api/config', (_req, res) => res.json(publicConfig()));
app.post('/api/connect', async (req, res) => {
  try { const s = await connectTikTok(req.body?.username, req.body?.eulerApiKey); res.json({ ok: true, tiktok: s }); }
  catch (e) { res.status(400).json({ ok: false, error: e.message }); }
});
app.post('/api/disconnect', async (_req, res) => { await disconnectTikTok(); res.json({ ok: true, tiktok: state.tiktok }); });
app.post('/api/demo', (req, res) => { setDemo(req.body?.enabled ?? !state.demoMode); res.json({ ok: true, demoMode: state.demoMode }); });
app.post('/api/test-gift', (req, res) => {
  const b = req.body || {};
  let cid = b.countryId;
  if (!cid && b.giftName) cid = countryForGift(b.giftName);
  if (!countryById(cid)) return res.status(400).json({ ok: false, error: 'Unknown countryId. Use one of: ' + countries.map((c) => c.id).join(', ') });
  const c = countryById(cid);
  const coins = Math.max(1, Number(b.coins) || 1);
  const repeat = Math.max(1, Number(b.repeatCount) || 1);
  const msg = emitBoost({ countryId: cid, coins: coins * repeat, repeatCount: repeat, giftName: b.giftName || c.giftName || 'Test gift', sender: b.sender || 'host_test', source: 'test', targetedBy: 'test' });
  res.json({ ok: true, boost: msg });
});
app.post('/api/test-chat', (req, res) => {
  const b = req.body || {};
  handleChat({ uniqueId: b.sender || 'host_test', nickname: b.sender || 'host_test', comment: b.comment || '' });
  res.json({ ok: true, team: teamByUser.get(b.sender || 'host_test') || null });
});
app.post('/api/reset-scores', (_req, res) => {
  for (const c of countries) scores[c.id] = 0;
  saveScores();
  broadcast({ type: 'scores', scores });
  broadcast({ type: 'reset' });
  logEvent({ kind: 'system', text: 'Leaderboard reset.' });
  res.json({ ok: true, scores });
});

server.listen(PORT, () => {
  console.log('African Country Car Race running:');
  console.log('  Game:       http://localhost:' + PORT + '/');
  console.log('  Host panel: http://localhost:' + PORT + '/host.html');
  if (state.demoMode) { setDemo(true); console.log('  Demo Mode is ON (simulated gifts).'); }
  if (process.env.TIKTOK_USERNAME) connectTikTok(process.env.TIKTOK_USERNAME).catch((e) => console.error('Auto-connect failed:', e.message));
});
