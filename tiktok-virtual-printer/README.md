# TikTok Live Virtual Printer

A vertical 1080x1920 interactive TikTok Live game. A virtual plotter/printer stamps each gifter's circular TikTok profile picture and @username onto a continuously scrolling tan paper roll. **The bigger the gift, the bigger the print.**

| Tier | Coins | What gets printed |
|---|---|---|
| **Print** | 1–9 (e.g. Rose) | Small circular avatar + @username. Several small prints are packed 2 side-by-side or in a 2x2 grid. |
| **Big** | 10–99 | Large circular portrait with a gold ring, bold @username and a gift/coins pill. |
| **Legendary VIPP** | 100+ | Jumps to the front of the print queue. Full-width red-and-gold winged star crest with crown, the viewer's avatar, @username banner and gift/coins label. |

Change the thresholds in `config.json` (`tiers.print/big/vip.minCoins`).

## Quick start (5 steps)

1. Install **Node.js 20+** from https://nodejs.org.
2. Unzip this folder, open a terminal / Command Prompt inside it and run:
   ```
   npm install
   npm start
   ```
   Leave that window open. The printer runs at http://localhost:3001 (port 3001, so it can run alongside the Africa Cup car race on port 3000).
3. Open **TikTok LIVE Studio**, set the canvas to vertical 1080x1920, click **Add Source -> Link** and paste `http://localhost:3001`. Demo Mode is ON by default, so you immediately see sample portraits, big prints and VIP badges being printed.
4. Click **Go LIVE** in TikTok LIVE Studio (you must be live before the connector can attach to your room).
5. Open `http://localhost:3001/host.html` in your browser, type your TikTok username (plus an optional free EulerStream API key from https://www.eulerstream.com/register) and click **Connect**. Demo Mode turns off automatically and real viewer gifts print their portraits.

Add `?clean=1` to the printer URL to hide the small status badge (DEMO MODE / LIVE).

## Host Control Panel (http://localhost:3001/host.html)

- Connect / disconnect your TikTok LIVE.
- Toggle Demo Mode, toggle the bottom campfire glow, **Clear Paper**.
- Test prints: **Test Print (1 coin)**, **Test Big (15 coins)**, **Test Legendary VIPP (100 coins)**, **Test 4 small prints (2x2 grid)**, custom coin amount, with an optional username.
- Live print queue count, stats, top printers and event log.

## TikFinity fallback

If you prefer TikFinity Desktop (Windows), open `http://localhost:3001/?tikfinity=1` as the Link source. The page connects directly to TikFinity at `ws://127.0.0.1:21213/` and prints its gift events with the same tier rules and streak handling.

## How it works

- `server.js` connects to your TikTok LIVE room with `tiktok-live-connector` (gift + chat events), reads the sender's username, profile picture and gift coin value, handles gift streaks with incremental deltas so combos are not double-counted, picks the tier from `diamondCount x count`, and pushes print jobs to the browser over WebSocket. VIP jobs jump ahead of queued normal jobs.
- `/api/avatar?url=...` proxies TikTok profile pictures (https only) with CORS headers, so the canvas can draw them. If a picture cannot be loaded, a colorful initials avatar is returned instead.
- `public/index.html` draws the scene on a 1080x1920 canvas: metallic printer chassis, two steel guide rails, a print head that sweeps left-right while each portrait is revealed strip by strip from top to bottom, the tan perforated paper roll, the right-side 3-tier legend and the animated campfire glow at the bottom.

## Configuration

`config.json` -> `settings`: `scrollSpeed`, `catchUpScrollSpeed` (paper feed speed between prints while jobs wait), `printSpeed`, `showCampfire`, `demoMode`, `demoIntervalMs`, `smallBatchWaitMs` (how long a lone small print waits for a partner so small prints pack 2-up).

`.env` (copy from `.env.example`): `PORT`, `TIKTOK_USERNAME`, `EULER_API_KEY`.

## REST API

`GET /api/status`, `GET /api/config`, `POST /api/connect {username, eulerApiKey}`, `POST /api/disconnect`, `POST /api/demo {enabled}`, `POST /api/campfire {enabled}`, `POST /api/test-print {coins, username}`, `POST /api/clear-paper`, `GET /api/avatar?url=...&name=...`, `GET /api/demo-avatar?seed=...`.

## Stream tips

Talk over the stream on mic (ideally with a face cam) and react to the prints so TikTok does not treat it as an unattended loop, and avoid on-screen "send gifts" text.
