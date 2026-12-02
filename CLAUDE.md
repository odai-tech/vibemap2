# vibemap2

**Stack:** TypeScript

## Commands

| Command | Does |
|---|---|
| `npm run dev` | `node scripts/dev.mjs` |
| `npm run build` | `npm run build -w client` |
| `npm run start` | `NODE_ENV=production node --disable-warning=ExperimentalWarni` |
| `npm run seed` | `node --disable-warning=ExperimentalWarning server/src/seed.t` |
| `npm run check` | `tsc -p server/tsconfig.json && tsc -p client/tsconfig.json` |
| `npm test` | `node --disable-warning=ExperimentalWarning --test server/tests/*.test.ts` |

## State

_Update this block before finishing a session._

- **2026-12-02 — Git Backup + Cloud CI Safety Net:**
  - Fixed stray `can ` prefix on line 1 of `client/src/styles.css`.
  - Added `.github/workflows/ci.yml` (Node 24: `npm ci`, `npm run check`, `npm test`, `npm run build` on PRs and pushes) so changes are verified in the cloud before merging to `main`.
  - **Verified (`2026-12-02`):** `npm run check` (0 errors), `npm test` (3/3 passed), `npm run build` (`vite build` succeeded), and pushed to `origin/main`.
  - **Next:** Develop new features on branches (`git switch -c feat/...`) + PRs rather than `main`; for off-Mac hosting of the persistent Node + SQLite + WebSocket server, deploy to a container host (Railway / Fly.io) with separate staging and production environments.

- **2026-11-26 — Full-stack Trust & Safety, Clustering, Host Editing, Discovery, and Bundle Optimization:**
  - **Trust & Safety (`server/src/routes/safety.ts`, `db.ts`, `repo.ts`, `ReportDialog.tsx`):** Added `user_blocks` and `reports` SQLite tables + `GET /api/me/blocks`, `POST/DELETE /api/users/:id/block`, and `POST /api/reports` (`pin` | `user` | `message` | `dm`). Blocking removes mutual friendships/hosted pin memberships and filters blocked users across `/api/pins`, `/api/explore`, `/api/radar`, `/api/people`, `/api/friends`, `/api/dm`, pin chat, and live WebSockets (`ws.ts`). Reporting a pin immediately hides it from the reporter. Added native `<dialog>` `ConfirmDialog` (`bits.tsx`) and `ReportDialog.tsx` across `PinDetail`, `UserProfileSheet`, `MessagesSheet`, and `ProfilePanel` unblock management.
  - **Production CSP & Lazy Map Loading (`server/src/lib/http.ts`, `App.tsx`):** Fixed production `Content-Security-Policy` to allow Esri tile origins (`https://server.arcgisonline.com https://*.arcgisonline.com`) and `ws:`/`wss:` WebSockets. Code-split `MapView` via `React.lazy` so `Welcome` loads without downloading the 1 MB `maplibre-gl` chunk.
  - **Map Clustering, Live Beacon, and Filtering (`MapView.tsx`, `TopBar.tsx`):** Added zoom-adaptive grid clustering (`<ClusterMarker>`) below zoom `14.5`, live pulsing `<UserLocationMarker>` when `locateMe()` runs, `liveOnly` + `filterType` (`TABLE`/`EVENT`/`MOMENT`/`DROP`) quick filters, live matching count, `/` / `⌘K` search shortcut, and `?pin=` / `?user=` deep links + one-tap `sharePin`.
  - **All Pages Upgraded:**
    - `CreateWizard.tsx` + `PATCH /api/pins/:id`: host pin editing, custom `#tag` input (up to 6), character counters, custom `datetime-local` picker.
    - `PinDetail.tsx`: host edit/share/report actions, native delete confirmation, per-message reporting, and `Load earlier` chat pagination.
    - `ExplorePanel.tsx`: proximity `distanceKm` badges, category filter, `Open seats` toggle, `Joined` badge, refresh button.
    - `PeoplePanel.tsx`: search filter, `Sent waves` (`friends.outgoing`) with cancel (`DELETE /api/friends/:userId`), one-tap Message button on friends.
    - `ActivityPanel.tsx`: All/Unread filter, `Mark all read`, clickable actor avatars, and map fly-to on pin notifications.
    - `ProfilePanel.tsx`: inline Name/Bio/Status editing, `Your active vibes` (`GET /api/me/pins`), opt-in `Live browser alerts` toggle, and `Blocked users` unblock list.
    - `MessagesSheet.tsx`: inbox search, `Load earlier messages` pagination, report/block header actions.
    - `bits.tsx` / `styles.css` / `Welcome.tsx`: unique `useId()` SVG gradients in `MatchRing`, deduplicated reduced-motion CSS, `dialog:modal` `overscroll-behavior: contain`, `autoComplete` attributes.
  - **Verified (`2026-11-26`):** `npm run check` (`tsc` server + client, 0 errors), `npm test` (`server/tests/api.test.ts` — 3/3 integration tests passed), `npm run build` (`vite build` succeeded, `MapView` split to `9.86 kB` + `1,053 kB` lazy `maplibre`), and production `http://127.0.0.1:8799` CSP + `/api/health` verified. Not verified in live Chrome UI yet (`DevToolsActivePort` unavailable because Chrome remote debugging is off).
- Last touched: 2026-09-02 (mobile/iPhone pass, then map feel + celebration effects)
- Runs at http://localhost:3000 (`npm run dev`); API on 8787. Demo: "Explore the demo city".

**Fixed this session**
- `scripts/dev.mjs` pins `PORT=8787` for the API. An ambient `PORT` (preview harness,
  Heroku/Railway/Fly) made it steal the client's 3000 and break the Vite proxy.
- `MapView.tsx` observes the container with a ResizeObserver. Maplibre v5 sets canvas
  size in JS, so a map built while the container is 0x0 stuck at 400x300 forever. Keep.
- `MapView.tsx` no longer gates setup on `load`/`style.load`. Both are dispatched from
  maplibre's rAF loop, which iOS Safari suspends for backgrounded tabs — the map came
  back permanently empty. Markers/getBounds/camera all work on a fresh instance.
- `mapStyles.ts`: CARTO -> Esri everywhere. **CARTO now stamps "API KEY REQUIRED" on
  every tile at every zoom**, so all three styles were watermarked. Esri is keyless and
  its dark tile is ~4x smaller (13KB vs 55KB). Don't go back to CARTO without a key.
- `Nav.tsx` z-520 -> z-620 (both bars). Sheets are z-610 and their scrim z-600, so on a
  phone the tab bar was unreachable whenever a panel was open. `Sheet.tsx` uses the new
  `.pb-sheet` so content clears the floating bar.
- `AtmosphereGlow` writes to the DOM instead of setState. It ran on every `move` frame,
  re-rendering every marker each frame of a pan.
- Import cycle avoided: `lib/mapRef.ts` holds the live map so `ws.ts` can place effects
  without importing MapView (that would close actions -> ws -> MapView -> actions).
  Same reason `dm.ts` is separate from actions.ts. Don't import MapView from lib/.

**Mobile/iOS**
- Phones: antialias off, tile cache 60, `IS_PHONE` in MapView.tsx.
- styles.css `@media (pointer: coarse)`: blur 22/32px -> 12/16px, `touch-action:
  manipulation`, no tap highlight, inputs forced to 16px (stops iOS focus zoom).
- Safe areas: `.pt-safe` (TopBar, clears notch/Dynamic Island), `.px-safe`, `.pb-sheet`.
- Added apple-touch-icon + PNG icons (180/192/512) and iOS web-app meta; manifest had
  only an SVG, which iOS ignores. Regenerate with `qlmanage -t` + `sips`.
- `prefers-reduced-motion` honoured.

**Map feel + celebrations**
- Markers are culled to a bounds box padded by half a screen, recomputed on `moveend`
  only (never per frame), and skipped entirely below zoom 4.5.
- Tapping a marker eases it clear of the bottom sheet (`IS_PHONE` ? 0.42 : 0.62 of the
  container height); `openPinFromList` already did this, direct map taps did not.
- `.vibe-marker::before` widens the hit area to ~44px; `:active` press state and a
  one-shot `.tapped` ring give touch feedback (hover never fires on a phone).
- `lib/celebrate.ts`: one shared canvas + rAF loop, a burst per category — PARTY
  fireworks, MUSIC notes, CHILL bubbles, OUTDOOR leaves, STUDY sparks, SPORT streaks,
  NETWORKING coins, FOOD confetti. Counts drop 40% on phones; reduced-motion returns
  early. Fires on join, on create, and on a live `pin:new` at its map position (only if
  on screen). Replaced lib/confetti.ts.

**Known / not done**
- maplibre-gl is 284KB gzipped and loads eagerly — the dominant mobile payload.
- No marker clustering. Culling helps, but a dense city still needs clustering.
- Vite HMR websocket is flaky inside the Claude browser pane. Worse: once HMR has run,
  a devtools `import('/src/state/store.ts')` resolves to a SECOND module instance (the
  app holds `store.ts?t=...`), which reads as boot:'loading' with 0 pins. That is a
  measurement artifact — check the DOM, not a re-imported module.
- Next: trust & safety (reports/blocks), then web push.
