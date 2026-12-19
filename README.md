# Africa Cup Live - African Country Car Race (TikTok Live interactive game)

A vertical 9:16 live racing game with 12 African countries, one race car per lane.
Viewers' TikTok gifts boost their country's car, exactly like the country horse-race lives:
everything is automatic, nobody clicks anything during the stream.

The game includes **all 54 African countries**. The screen shows **12 lanes** at a time:
- At the start of each heat the 12 lanes are **Cameroon + its neighbours** (below).
- The lanes are re-sorted so the leading and most-gifted countries are at the top.
- Any of the other 42 countries jumps into the visible top 12 as soon as a viewer types it in chat or a gift boosts it.

| Lane | Country | Gift that boosts it |
|---|---|---|
| 1 | Cameroon | Rose |
| 2 | Nigeria | TikTok |
| 3 | Chad | Ice Cream Cone |
| 4 | Central African Republic (CAR) | Finger Heart |
| 5 | Republic of the Congo (Congo) | GG |
| 6 | Gabon | Heart Me |
| 7 | Equatorial Guinea | Doughnut |
| 8 | DR Congo | Perfume |
| 9 | Benin | Tennis |
| 10 | Togo | Mishka Bear |
| 11 | Ghana | Cap |
| 12 | Ivory Coast | Flame Heart |

Other countries: Algeria, Angola, Botswana, Burkina Faso, Burundi, Cabo Verde, Comoros, Djibouti, Egypt, Eritrea, Eswatini, Ethiopia, Gambia, Guinea, Guinea-Bissau, Kenya, Lesotho, Liberia, Libya, Madagascar, Malawi, Mali, Mauritania, Mauritius, Morocco, Mozambique, Namibia, Niger, Rwanda, Sao Tome and Principe, Senegal, Seychelles, Sierra Leone, Somalia, South Africa, South Sudan, Sudan, Tanzania, Tunisia, Uganda, Zambia, Zimbabwe. They have no fixed gift; viewers join them by typing the country in chat (English or French names work, e.g. Senegal, Kenya, Rwanda).

### Bigger gift = bigger boost
The boost depends on the total coins of the gift (gift value x streak count):

| Total coins | Tier | Effect |
|---|---|---|
| 1-4 | Boost | standard glow and flames |
| 5-29 | SUPER | gold glow, longer flames |
| 30-99 | MEGA | orange/magenta aura, huge flame trail |
| 100+ | HYPER | bright halo, massive burst |

## How gifts boost the cars (automatic)
1. **Gift-per-country:** each lane is tied to one gift (shown on the left edge). When anyone sends that gift, that country's car gets a boost. Bigger coin value / longer streaks = bigger boost.
2. **Pick your team in chat:** when a viewer types any of the 54 country names or aliases in chat (e.g. "Cameroon", "CM", "237", "Naija"), the game remembers that viewer belongs to that country and gives the car a small free nudge (once per viewer every 8 seconds). After that, **any** gift that viewer sends (even a gift not in the list, like a Lion) boosts their chosen country.
3. **Streaks:** combo gifts (Rose x10 etc.) are counted gift by gift as they arrive, never double-counted.
4. The first car to reach the checkered finish line on the right wins the heat: winner banner + confetti for 3 seconds, +1 on the Gold/Silver/Bronze leaderboard at the top, then the next heat starts.

## Setup (Windows or Mac)
1. Install **Node.js LTS** (version 20 or newer) from https://nodejs.org
2. Unzip this folder, open a terminal/command prompt inside it.
3. Run: `npm install`
4. Run: `npm start`
5. Open http://localhost:3000 in your browser. Demo Mode is on by default, so you will see simulated gifts racing immediately.
6. In **TikTok LIVE Studio**: add a **Source -> Link** (browser source), URL `http://localhost:3000`, size **1080 x 1920** (vertical). Start your LIVE.
7. Open http://localhost:3000/host.html in another tab or on a second screen. This is your **Host Control Panel**:
   - Type your TikTok username and click **Connect to my LIVE** (you must already be LIVE). Demo Mode switches off automatically.
   - **Toggle Demo Mode** on/off.
   - **Send Test Gift** buttons (1 / 5 / 10 coins) for every country, plus a test chat box.
   - **Reset leaderboard**.
   - Live event log of every gift, chat team pick and heat winner.

Optional: copy `.env.example` to `.env` to set `PORT`, `TIKTOK_USERNAME` (auto-connect on startup) or `EULER_API_KEY`.

## TikTok connection notes
- The bridge uses the open-source `tiktok-live-connector` library (v2), which reads your LIVE room's public events. It is unofficial and not made by TikTok.
- If connecting fails with a rate-limit / signing error, create a free API key at https://www.eulerstream.com/register and paste it into the "EulerStream API key" box in the Host Panel (or put it in `.env`).
- If you disconnect or the stream drops, the server retries every 15 seconds.

## TikFinity alternative
If you prefer TikFinity Desktop (Windows), open `http://localhost:3000/?tikfinity=1`. The game then listens directly to TikFinity at `ws://127.0.0.1:21213/` and applies the same gift/chat rules in the browser.

## Tuning
Edit `config.json` -> `tuning`:
- `baseSpeed`: cruising speed of every car (pixels/second)
- `boostPerCoin`: extra speed per coin of gift value
- `boostDurationMs`: how long a boost lasts
- `chatNudge`: free push when a viewer types their country
- `chatCooldownMs`: per-viewer cooldown for chat nudges
- `heatCelebrationMs`: winner banner duration
- `demoMode`: start in demo mode

You can also change country names, chat aliases and mapped gift names in `config.json`.
Leaderboard scores are saved in `scores.json`.

## Stream tips
- Talk and commentate during the races (face cam helps). TikTok penalizes LIVE streams that look like unattended loops or gift begging, so avoid "send gifts" text on screen.
- Check in your TikTok app that LIVE access and gift payouts/withdrawals are available for your account and country.

## Files
- `server.js` - web server, WebSocket broadcast, TikTok Live bridge, demo simulator, host API
- `config.json` - countries, gift mapping, tuning
- `public/index.html` - the game screen (Canvas, 1080x1920)
- `public/host.html` - host control panel
