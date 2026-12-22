// TikTok Live Virtual Printer - Express + WebSocket + TikTok Live gift bridge
import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import dns from 'node:dns/promises';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(__dirname, 'config.json');
const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
const tiers = Object.assign({
  print: { label: 'Print', minCoins: 1 },
  big: { label: 'Big', minCoins: 10 },
  vip: { label: 'Legendary VIPP', minCoins: 100 },
}, config.tiers);
const settings = Object.assign({ scrollSpeed: 46, printSpeed: 330, showCampfire: true, demoMode: true, demoIntervalMs: 2500, smallBatchWaitMs: 1400, legendSide: 'right' }, config.settings);
const PORT = Number(process.env.PORT) || 3001;

// ---------- state ----------
const state = {
  demoMode: process.env.TIKTOK_USERNAME ? false : !!settings.demoMode,
  showCampfire: !!settings.showCampfire,
  tiktok: { status: 'disconnected', username: null, roomId: null, error: null },
};
const streakSeen = new Map();   // uniqueId|giftId -> last repeatCount of a streak
const eventLog = [];
const pending = [];             // server-side mirror of the client print queue (for the host panel count)
let jobSeq = 0;
let stats = { gifts: 0, prints: 0, print: 0, big: 0, vip: 0, coins: 0 };
let topPrinters = new Map();    // username -> coins
let paperClears = 0;

// ---------- helpers ----------
function tierFor(coins) {
  if (coins >= tiers.vip.minCoins) return 'vip';
  if (coins >= tiers.big.minCoins) return 'big';
  return 'print';
}
function publicConfig() { return { title: config.title || 'VIRTUAL PRINTER', tiers, settings: { ...settings, showCampfire: state.showCampfire } }; }

function estimateJobMs(job) {
  const h = job.tier === 'vip' ? 760 : job.tier === 'big' ? 640 : 300;
  return (h / Math.max(60, settings.printSpeed)) * 1000 + 400;
}

// ---------- http + ws ----------
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.get('/config.json', (_req, res) => res.json(publicConfig()));
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

function broadcast(msg) {
  const data = JSON.stringify(msg);
  for (const ws of wss.clients) if (ws.readyState === WebSocket.OPEN) ws.send(data);
}
function clientCount() { return [...wss.clients].filter((w) => w.readyState === WebSocket.OPEN).length; }
function statusPayload() {
  return { type: 'status', demoMode: state.demoMode, showCampfire: state.showCampfire, tiktok: state.tiktok, queue: pending.length, stats, clients: clientCount(), topPrinters: [...topPrinters.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([username, coins]) => ({ username, coins })) };
}
function logEvent(entry) {
  const e = { time: new Date().toISOString(), ...entry };
  eventLog.push(e); if (eventLog.length > 200) eventLog.shift();
  broadcast({ type: 'log', entry: e });
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'hello', config: publicConfig(), status: statusPayload(), pending }));
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(String(raw)); } catch { return; }
    if (m && m.type === 'printed' && m.id != null) {
      const i = pending.findIndex((j) => j.id === m.id);
      if (i >= 0) pending.splice(i, 1);
      broadcast(statusPayload());
    }
  });
});
// safety: if no game screen is open to acknowledge prints, drain the mirror queue on a timer
setInterval(() => {
  if (clientCount() > 0 || !pending.length) return;
  pending.shift();
  broadcast(statusPayload());
}, 3000);

// ---------- print queue ----------
function enqueuePrint({ username, avatarUrl, coins, giftName, repeatCount = 1, source = 'gift' }) {
  coins = Math.max(1, Math.round(Number(coins) || 1));
  const tier = tierFor(coins);
  const job = {
    id: ++jobSeq,
    username: String(username || 'viewer').replace(/^@/, '').slice(0, 32),
    avatarUrl: avatarUrl || '',
    tier,
    coins,
    giftName: giftName || 'Gift',
    repeatCount: Math.max(1, Number(repeatCount) || 1),
    source,
    at: Date.now(),
  };
  if (tier === 'vip') {
    // VIP jumps ahead of every queued normal (print/big) job, but stays behind earlier VIPs
    let i = 0; while (i < pending.length && pending[i].tier === 'vip') i++;
    pending.splice(i, 0, job);
  } else pending.push(job);
  if (pending.length > 300) pending.splice(0, pending.length - 300);
  stats.prints++; stats[tier]++; stats.coins += coins;
  topPrinters.set(job.username, (topPrinters.get(job.username) || 0) + coins);
  const msg = { type: 'print', job, queue: pending.length };
  broadcast(msg);
  logEvent({ kind: source, tier, text: (tier === 'vip' ? '[LEGENDARY VIPP] ' : tier === 'big' ? '[BIG] ' : '[PRINT] ') + '@' + job.username + ' sent ' + job.giftName + (job.repeatCount > 1 ? ' x' + job.repeatCount : '') + ' (' + coins + ' coin' + (coins > 1 ? 's' : '') + ')' });
  broadcast(statusPayload());
  return job;
}

// ---------- gift processing ----------
function handleGift(g) {
  // g: { uniqueId, nickname, avatarUrl, giftId, giftName, giftType, repeatCount, repeatEnd, diamondCount }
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
  stats.gifts++;
  const diamonds = Math.max(1, Number(g.diamondCount) || 1);
  enqueuePrint({ username: g.nickname || g.uniqueId, avatarUrl: g.avatarUrl, coins: diamonds * count, giftName: g.giftName || 'Gift', repeatCount: count, source: 'gift' });
}
function pickAvatar(u) {
  if (!u) return '';
  if (typeof u.profilePictureUrl === 'string' && u.profilePictureUrl) return u.profilePictureUrl;
  for (const k of ['avatarThumb', 'avatarMedium', 'avatarLarge']) {
    const a = u[k];
    if (!a) continue;
    if (typeof a === 'string') return a;
    const list = a.urlList || a.url_list || a.urls;
    if (Array.isArray(list) && list[0]) return list[0];
    if (typeof a.url === 'string') return a.url;
  }
  return '';
}

// ---------- avatars ----------
function hashStr(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function esc(s) { return String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c])); }
const PALETTES = [['#ff7a59', '#ffd166'], ['#6a5cff', '#25f4ee'], ['#fe2c55', '#ff9a3c'], ['#11998e', '#38ef7d'], ['#8e2de2', '#ff6ec7'], ['#f7971e', '#ffd200'], ['#2193b0', '#6dd5ed'], ['#c31432', '#240b36'], ['#00b09b', '#96c93d'], ['#ee0979', '#ff6a00']];
function initialsOf(name) {
  const parts = String(name || '?').replace(/[^\p{L}\p{N} ._-]/gu, '').split(/[ ._-]+/).filter(Boolean);
  const s = parts.length >= 2 ? parts[0][0] + parts[1][0] : (parts[0] || '?').slice(0, 2);
  return s.toUpperCase();
}
function initialsSvg(name) {
  const h = hashStr(name); const [a, b] = PALETTES[h % PALETTES.length];
  return '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient></defs><rect width="256" height="256" fill="url(#g)"/><circle cx="128" cy="128" r="118" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="6"/><text x="128" y="128" dy=".36em" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="104" fill="#fff">' + esc(initialsOf(name)) + '</text></svg>';
}
// Vibrant generated portrait (used for Demo Mode and host test prints)
function demoAvatarSvg(seed) {
  const h = hashStr(seed);
  const r = (n) => ((h >>> (n * 3)) ^ Math.imul(h, n + 7)) >>> 0;
  const [bg1, bg2] = PALETTES[h % PALETTES.length];
  const skins = ['#f6d2b0', '#e8b98f', '#c98a5b', '#a56a3f', '#7b4a2a', '#5a331c', '#fbe0c8'];
  const skin = skins[r(1) % skins.length];
  const hairs = ['#1b1410', '#2e1d12', '#4a2c17', '#0d0d0d', '#6b3e1e', '#b5651d', '#c9a227', '#d63384', '#3b4cca'];
  const hair = hairs[r(2) % hairs.length];
  const shirts = ['#fe2c55', '#25f4ee', '#ffc93c', '#7c4dff', '#22c55e', '#ff7a18', '#f5f5f5', '#1e3a8a'];
  const shirt = shirts[r(3) % shirts.length];
  const style = r(4) % 5; // hair style
  const glasses = r(5) % 4 === 0;
  const smile = r(6) % 3 !== 0;
  let hairBack = '';
  if (style === 1) hairBack = '<circle cx="128" cy="112" r="78" fill="' + hair + '"/><circle cx="66" cy="150" r="26" fill="' + hair + '"/><circle cx="190" cy="150" r="26" fill="' + hair + '"/>';
  if (style === 3) hairBack = '<rect x="58" y="70" width="140" height="150" rx="50" fill="' + hair + '"/>';
  let hairFront = '<path d="M62 118 Q64 52 128 50 Q192 52 194 118 Q176 84 140 86 Q100 84 62 118Z" fill="' + hair + '"/>';
  if (style === 2) hairFront = '<path d="M60 120 Q60 48 128 46 Q196 48 196 120 L196 104 Q128 70 60 104Z" fill="' + hair + '"/><circle cx="128" cy="44" r="20" fill="' + hair + '"/>';
  if (style === 4) hairFront = '<path d="M60 116 Q70 56 128 54 Q186 56 196 116 Q150 96 60 116Z" fill="' + hair + '"/>';
  const mouth = smile ? '<path d="M108 160 Q128 180 148 160" stroke="#7a2e2e" stroke-width="6" fill="none" stroke-linecap="round"/>' : '<path d="M112 166 L144 166" stroke="#7a2e2e" stroke-width="6" stroke-linecap="round"/>';
  const gl = glasses ? '<g fill="none" stroke="#1a1a1a" stroke-width="5"><circle cx="104" cy="128" r="18"/><circle cx="152" cy="128" r="18"/><path d="M122 128 L134 128"/></g>' : '';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + bg1 + '"/><stop offset="1" stop-color="' + bg2 + '"/></linearGradient><clipPath id="c"><circle cx="128" cy="128" r="128"/></clipPath></defs><g clip-path="url(#c)"><rect width="256" height="256" fill="url(#b)"/><circle cx="128" cy="128" r="110" fill="rgba(255,255,255,.12)"/>' + hairBack + '<path d="M40 256 Q48 196 128 192 Q208 196 216 256Z" fill="' + shirt + '"/><rect x="112" y="168" width="32" height="34" rx="12" fill="' + skin + '"/><ellipse cx="128" cy="124" rx="62" ry="70" fill="' + skin + '"/><ellipse cx="66" cy="128" rx="10" ry="14" fill="' + skin + '"/><ellipse cx="190" cy="128" rx="10" ry="14" fill="' + skin + '"/>' + hairFront + '<ellipse cx="104" cy="128" rx="6" ry="7" fill="#1a1a1a"/><ellipse cx="152" cy="128" rx="6" ry="7" fill="#1a1a1a"/><circle cx="106" cy="126" r="2" fill="#fff"/><circle cx="154" cy="126" r="2" fill="#fff"/><path d="M94 112 Q104 106 114 112" stroke="' + hair + '" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M142 112 Q152 106 162 112" stroke="' + hair + '" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M128 134 Q122 146 130 148" stroke="rgba(0,0,0,.25)" stroke-width="4" fill="none" stroke-linecap="round"/>' + mouth + gl + '<circle cx="92" cy="150" r="9" fill="rgba(255,90,90,.22)"/><circle cx="164" cy="150" r="9" fill="rgba(255,90,90,.22)"/></g></svg>';
}

app.get('/api/demo-avatar', (req, res) => {
  const seed = String(req.query.seed || 'demo');
  res.set('Content-Type', 'image/svg+xml; charset=utf-8');
  res.set('Cache-Control', 'public, max-age=86400');
  res.set('Access-Control-Allow-Origin', '*');
  res.send(demoAvatarSvg(seed));
});

const avatarCache = new Map(); // url -> { buf, type, at }
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a >= 224;
  }
  const l = ip.toLowerCase();
  return l === '::1' || l === '::' || l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe80') || l.startsWith('::ffff:127.');
}
async function safeHttpsUrl(raw) {
  let u; try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local')) return null;
  try {
    const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
    if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) return null;
  } catch { return null; }
  return u;
}
function sendFallback(res, name) {
  res.set('Content-Type', 'image/svg+xml; charset=utf-8');
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Cache-Control', 'no-store');
  res.send(initialsSvg(name));
}
app.get('/api/avatar', async (req, res) => {
  const raw = String(req.query.url || '');
  const name = String(req.query.name || 'viewer');
  if (!raw) return sendFallback(res, name);
  if (raw.startsWith('/api/demo-avatar')) {
    const seed = new URL(raw, 'http://x').searchParams.get('seed') || name;
    res.set('Content-Type', 'image/svg+xml; charset=utf-8'); res.set('Access-Control-Allow-Origin', '*');
    return res.send(demoAvatarSvg(seed));
  }
  const cached = avatarCache.get(raw);
  if (cached && Date.now() - cached.at < 30 * 60 * 1000) {
    res.set('Content-Type', cached.type); res.set('Access-Control-Allow-Origin', '*'); res.set('Cache-Control', 'public, max-age=1800');
    return res.send(cached.buf);
  }
  try {
    let url = await safeHttpsUrl(raw);
    if (!url) throw new Error('blocked url');
    let resp = null;
    for (let hop = 0; hop < 4; hop++) {
      resp = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.tiktok.com/' } });
      if (resp.status >= 300 && resp.status < 400 && resp.headers.get('location')) {
        url = await safeHttpsUrl(new URL(resp.headers.get('location'), url).href);
        if (!url) throw new Error('blocked redirect');
        resp = null; continue;
      }
      break;
    }
    if (!resp || !resp.ok) throw new Error('fetch failed ' + (resp && resp.status));
    const type = (resp.headers.get('content-type') || 'image/jpeg').split(';')[0];
    if (!type.startsWith('image/')) throw new Error('not an image');
    const buf = Buffer.from(await resp.arrayBuffer());
    if (!buf.length || buf.length > 6 * 1024 * 1024) throw new Error('bad size');
    avatarCache.set(raw, { buf, type, at: Date.now() });
    if (avatarCache.size > 500) avatarCache.delete(avatarCache.keys().next().value);
    res.set('Content-Type', type); res.set('Access-Control-Allow-Origin', '*'); res.set('Cache-Control', 'public, max-age=1800');
    res.send(buf);
  } catch (e) {
    sendFallback(res, name);
  }
});

// ---------- demo simulator ----------
const demoNames = ['kofi_237', 'NIKA-UN', 'naija_queen', 'ama.gh', 'dakar_sn', 'abidjan.boy', 'GiftQueen', 'libreville_ga', 'malabo_gq', 'leopards_cd', 'MrSpeed', 'africa_unite', 'tchadien235', 'brazza_cg', 'rosie.xo', 'king_cmr', 'starlight', 'Zara'];
const smallGifts = [['Rose', 1], ['TikTok', 1], ['Finger Heart', 5], ['GG', 1], ['Ice Cream Cone', 1], ['Doughnut', 3]];
const midGifts = [['Perfume', 20], ['Hand Hearts', 10], ['Cap', 30], ['Sunglasses', 19], ['Little Crown', 99]];
const vipGifts = [['Money Gun', 500], ['Lion', 299], ['Galaxy', 1000], ['Drama Queen', 5000], ['Confetti', 100]];
let demoTimer = null;
let demoCount = 0;
const demoAvatar = (name) => '/api/demo-avatar?seed=' + encodeURIComponent(name);
function demoTick() {
  demoTimer = null;
  if (!state.demoMode) return;
  demoCount++;
  const name = demoNames[Math.floor(Math.random() * demoNames.length)];
  const cycle = demoCount % 7;
  if (cycle === 3) {
    const g = midGifts[Math.floor(Math.random() * midGifts.length)];
    enqueuePrint({ username: name, avatarUrl: demoAvatar(name), coins: g[1], giftName: g[0], source: 'demo' });
  } else if (cycle === 6) {
    const g = vipGifts[Math.floor(Math.random() * vipGifts.length)];
    enqueuePrint({ username: name, avatarUrl: demoAvatar(name), coins: g[1], giftName: g[0], source: 'demo' });
  } else {
    // small prints: often a burst of 2-4 so the 2-side-by-side and 2x2 layouts show up
    const burst = cycle === 1 || cycle === 4 ? 2 + Math.floor(Math.random() * 3) : 1;
    for (let i = 0; i < burst; i++) {
      const n = i === 0 ? name : demoNames[Math.floor(Math.random() * demoNames.length)];
      const g = smallGifts[Math.floor(Math.random() * smallGifts.length)];
      const repeat = Math.random() < 0.25 ? 2 + Math.floor(Math.random() * 4) : 1;
      enqueuePrint({ username: n, avatarUrl: demoAvatar(n), coins: Math.max(1, Math.round(g[1])) * repeat, giftName: g[0], repeatCount: repeat, source: 'demo' });
    }
  }
  demoTimer = setTimeout(demoTick, settings.demoIntervalMs * (0.8 + Math.random() * 0.4));
}
let manualDemoOff = false;
function setDemo(on, manual = false) {
  state.demoMode = !!on;
  if (manual) manualDemoOff = !state.demoMode;
  if (state.demoMode && !demoTimer) demoTimer = setTimeout(demoTick, 300);
  if (!state.demoMode && demoTimer) { clearTimeout(demoTimer); demoTimer = null; }
  logEvent({ kind: 'system', text: 'Demo Mode ' + (state.demoMode ? 'ON (simulated gifts).' : 'OFF.') });
  broadcast(statusPayload());
}

// ---------- TikTok Live connection ----------
let tiktokLib = null;
let connection = null;
let manualDisconnect = false;
let reconnectTimer = null;
async function loadTikTokLib() { if (!tiktokLib) tiktokLib = await import('tiktok-live-connector'); return tiktokLib; }
function setTikTok(patch) { Object.assign(state.tiktok, patch); broadcast(statusPayload()); }

async function connectTikTok(username, apiKey) {
  username = String(username || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?tiktok\.com\/@/i, '').replace(/\/live.*$/i, '');
  if (!username) throw new Error('Please enter a TikTok username.');
  await disconnectTikTok(true);
  manualDisconnect = false;
  const { TikTokLiveConnection, WebcastEvent, ControlEvent } = await loadTikTokLib();
  const key = apiKey || process.env.EULER_API_KEY || undefined;
  const opts = { enableExtendedGiftInfo: true, processInitialData: false };
  if (key) opts.apiKey = key;
  const conn = new TikTokLiveConnection(username, opts);
  connection = conn;
  setTikTok({ status: 'connecting', username, error: null, roomId: null });
  logEvent({ kind: 'system', text: 'Connecting to TikTok Live @' + username + ' ...' });

  conn.on(WebcastEvent.GIFT, (d) => {
    try {
      const u = d.user || {};
      const info = d.extendedGiftInfo || {};
      const gift = d.gift || {};
      handleGift({
        uniqueId: u.displayId || u.uniqueId || u.id || 'unknown',
        nickname: u.nickname || u.displayId || u.uniqueId,
        avatarUrl: pickAvatar(u),
        giftId: d.giftId,
        giftName: info.name || gift.name || '',
        giftType: info.type ?? gift.type ?? 0,
        diamondCount: info.diamond_count ?? info.diamondCount ?? gift.diamondCount ?? 1,
        repeatCount: d.repeatCount,
        repeatEnd: d.repeatEnd,
      });
    } catch (e) { console.error('gift handler', e); }
  });
  conn.on(WebcastEvent.CHAT, (d) => {
    try { const u = d.user || {}; logEvent({ kind: 'chat', text: '@' + (u.nickname || u.displayId || 'viewer') + ': ' + String(d.content || d.comment || '').slice(0, 120) }); } catch {}
  });
  conn.on(WebcastEvent.STREAM_END, () => { logEvent({ kind: 'system', text: 'The TikTok LIVE ended.' }); setTikTok({ status: 'ended' }); if (!state.demoMode && !manualDemoOff) setDemo(true); });
  conn.on(ControlEvent.DISCONNECTED, () => {
    if (connection !== conn || manualDisconnect) return;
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
    logEvent({ kind: 'system', text: 'Connected to TikTok Live @' + username + ' (room ' + (st?.roomId || '?') + '). Gifts now print viewer portraits!' });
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
app.get('/api/status', (_req, res) => res.json({ ...statusPayload(), log: eventLog.slice(-60), config: publicConfig() }));
app.get('/api/config', (_req, res) => res.json(publicConfig()));
app.post('/api/connect', async (req, res) => {
  try { const s = await connectTikTok(req.body?.username, req.body?.eulerApiKey); res.json({ ok: true, tiktok: s }); }
  catch (e) { res.status(400).json({ ok: false, error: e.message }); }
});
app.post('/api/disconnect', async (_req, res) => { await disconnectTikTok(); res.json({ ok: true, tiktok: state.tiktok }); });
app.post('/api/demo', (req, res) => { setDemo(req.body?.enabled ?? !state.demoMode, true); res.json({ ok: true, demoMode: state.demoMode }); });
app.post('/api/campfire', (req, res) => {
  state.showCampfire = req.body?.enabled ?? !state.showCampfire;
  broadcast({ type: 'settings', showCampfire: state.showCampfire });
  broadcast(statusPayload());
  res.json({ ok: true, showCampfire: state.showCampfire });
});
app.post('/api/test-print', (req, res) => {
  const b = req.body || {};
  let coins = Number(b.coins);
  if (!Number.isFinite(coins) || coins < 1) coins = b.tier === 'vip' ? 100 : b.tier === 'big' ? 15 : 1;
  const username = String(b.username || '').trim().replace(/^@/, '') || 'host_test';
  const count = Math.max(1, Number(b.repeatCount) || 1);
  const tier = tierFor(coins * (b.coinsArePerGift ? count : 1));
  const giftName = b.giftName || (tier === 'vip' ? 'Money Gun' : tier === 'big' ? 'Perfume' : 'Rose');
  const avatarUrl = b.avatarUrl || demoAvatar(username);
  const job = enqueuePrint({ username, avatarUrl, coins: b.coinsArePerGift ? coins * count : coins, giftName, repeatCount: count, source: 'test' });
  res.json({ ok: true, job, queue: pending.length });
});
app.post('/api/clear-paper', (_req, res) => {
  pending.length = 0; paperClears++;
  broadcast({ type: 'clear' });
  logEvent({ kind: 'system', text: 'Paper cleared and print queue emptied.' });
  broadcast(statusPayload());
  res.json({ ok: true, clears: paperClears });
});

server.listen(PORT, () => {
  console.log('TikTok Live Virtual Printer running:');
  console.log('  Printer:    http://localhost:' + PORT + '/');
  console.log('  Host panel: http://localhost:' + PORT + '/host.html');
  if (state.demoMode) { state.demoMode = false; setDemo(true); console.log('  Demo Mode is ON (simulated prints).'); }
  if (process.env.TIKTOK_USERNAME) connectTikTok(process.env.TIKTOK_USERNAME).catch((e) => console.error('Auto-connect failed:', e.message));
});
