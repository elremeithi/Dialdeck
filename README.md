# DialDeck: grouped speed dials with self-hosted sync

DialDeck is a new-tab speed dial extension modelled on the Group Speed Dial workflow. Your data stays in your browser and on **your own Nextcloud (or any WebDAV server)**. No third-party cloud, account or tracking is involved.

- **Browsers:** Chrome, Edge, Brave, Vivaldi and Opera (Manifest V3), plus Firefox 128+.
- **Sync:** WebDAV, built for Nextcloud on Unraid behind an nginx reverse proxy.
- **Encryption:** optional end-to-end encryption (AES-256-GCM), so your server only stores ciphertext.

---

## Features

| Area | What you get |
|---|---|
| **Groups** | Unlimited groups shown as tabs (pills, tabs or underline style; top or bottom). Each group can have an emoji and a colour. Drag tabs to reorder them and double-click to rename. Middle-click opens every dial in the group. Each group can override columns, dial size and aspect ratio, and can have its own background. You can choose a start group or reopen the last one you used. A group can be locked behind a PIN as a privacy screen. |
| **Dials** | Click, Ctrl/⌘-click (opens in a background tab), Shift-click (new window), middle-click, or open in a private window. Drag to reorder. Drop a dial on a group tab to move it, or onto a folder to file it. Duplicate, copy the URL, or move to another group or folder from the menu. Deletion has undo, and visits are counted. You can sort manually or by title, most visited or recently visited. |
| **Folders** | Folders hold dials and can contain sub-folders. A folder tile previews its contents in a 2×2 grid and opens in an overlay. "Open all" opens everything inside, and you can drag a dial out of a folder. |
| **Thumbnails** | Four kinds: **page screenshot** (taken in the background, or captured when you visit the page), **site logo** (apple-touch-icon, web manifest, SVG or favicon, placed on a matching background colour), **custom image** (upload, URL, paste, or drag an image onto a dial) and **letter tile**. Old screenshots can be refreshed automatically. Missing thumbnails can be regenerated in bulk. **Site icons (favicons)** are fetched once and synced, so every browser and the Android app show the same icons. Screenshots can be rendered by a self-hosted **Browserless v2** server (Settings → Thumbnails → Screenshot server), with ads and cookie banners blocked. Each page is then rendered once and the image synced to every device, including the Android app. |
| **Adding** | The "+" tile, the toolbar popup (takes an instant screenshot of the current page), the right-click menu on a page or link, the `Alt+Shift+D` shortcut, dragging links from any page onto the grid, adding all tabs in a window as a group, and a sidebar listing recently closed tabs, top sites, open tabs and bookmarks. |
| **Layouts** | **List** (the default): each dial is a row two tiles wide, showing the site logo or favicon and the page title. Row width, columns, height, spacing, icon size and source (logo, favicon, thumbnail, letters or none), card/flat/outline style, title size, one or two title lines, and an optional site address are all adjustable. **Tiles**: classic thumbnail tiles. **Every tab can use its own layout**: switch the current tab with the List/Tiles button in the toolbar, or right-click a tab → Layout. Each tab can also override any list or tile size (right-click → Edit group → Custom sizes); anything not overridden follows the defaults in Settings → Layout. |
| **Look** | OLED black (the default: pure #000 background and surfaces), dark, light or auto theme. Accent colour. Gradient, colour or image background, with dim and blur. Dial width, columns, aspect ratio, spacing, corner radius, opacity, shadow and hover effect (lift, zoom or glow). Title position (below, overlay or on hover), size and colour. Favicons, clock, custom font and custom CSS. |
| **Search** | Google, DuckDuckGo, Bing, Brave, Startpage, Ecosia, Kagi, Qwant, your browser's default engine, or a custom URL such as your own SearXNG. Typing filters dials across every group, and you can pick a result with ↓ and Enter. |
| **Keyboard** | `/` search · `1`–`9` open dial · `Alt+1`–`9` switch group · `[` `]` previous/next group · `N` new dial · `G` new group · `E`/`F2` edit hovered dial · `Del` delete hovered dial · `S` sync · `,` settings. The mouse wheel over the group bar switches groups, and you can turn that on for the whole page. |
| **Sync** | WebDAV to Nextcloud, ownCloud, Apache, nginx-dav, rclone and similar servers. Edits merge field by field, so changing a dial on two machines never loses either change. ETag/`If-Match` makes uploads safe even when two browsers sync at once. Images are deduplicated by content hash. The server keeps a daily snapshot (30 days by default, with restore). |
| **Backup & import** | A full JSON backup that includes images. Import from Group Speed Dial, Speed Dial 2, FVD and similar JSON backups (groups are detected automatically). Import browser bookmark folders (sub-folders become groups) or a bookmarks HTML file. Export your dials as bookmarks HTML. |
| **Safety** | "Lock layout" prevents accidental changes on a shared computer. You can ask for confirmation before deletes. Every deletion can be undone. |

**What Group Speed Dial has that DialDeck doesn't:** its proprietary cloud account (replaced by your own WebDAV) and its paid "Premium" server features.

---

## 1. Install the extension

Ready-built packages are in the [`builds/`](builds/) folder: [`dialdeck-chrome-1.8.0.zip`](builds/dialdeck-chrome-1.8.0.zip) and [`dialdeck-firefox-1.8.0.xpi`](builds/dialdeck-firefox-1.8.0.xpi). On GitHub, open a file and click **Download raw file**. To build them yourself, run `node build.mjs`; the output goes to `dist/` and no npm install is needed.

**Chrome / Edge / Brave / Vivaldi**
1. Unzip `dialdeck-chrome-<version>.zip` somewhere permanent.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the unzipped folder.
4. Open a new tab. If the browser asks whether to keep the changed new tab page, choose **Keep it**.

**Firefox / Waterfox** (140 or later)
- Download `dialdeck-firefox-<version>-signed.xpi` from the [latest release](https://github.com/elremeithi/Dialdeck/releases/latest) and open it in Firefox (or drag it onto a Firefox window), then confirm **Add**. It's signed by Mozilla, so it stays installed and updates install over it.
- The unsigned `dialdeck-firefox-<version>.xpi` can only be loaded temporarily: `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on**. Regular Firefox refuses to install it ("Firefox has prevented this site from installing an unverified add-on").
- On first open, click **Grant access** on the banner. Firefox treats site access as optional, and DialDeck needs it for thumbnails and to reach your server.

---

### Android (works with Waterfox)

Firefox-based Android browsers, Waterfox included, can't replace the new tab page and lack most extension features. DialDeck therefore has a small **Android app** that runs the same interface and syncs with the same Nextcloud folder:

- **Opening dials:** tap a dial or search and it opens in **Waterfox**. Waterfox is chosen automatically when it's installed; change it under Settings → Behaviour → "Open dials and searches with".
- **Adding pages:** in Waterfox, tap **Share → DialDeck**. The add-dial dialog opens with the page filled in, and you return to Waterfox after saving.
- **Everything else:** groups, folders, per-tab List/Tiles layouts, the OLED theme, search and end-to-end-encrypted sync. Long-press a dial or tab (or tap ⋮) for the menu, including **Move earlier / Move later** for reordering.
- **Thumbnails:** the phone fetches site logos itself. Screenshots for dials added on the phone are taken by your desktop browser after its next sync, then synced back.

**Install:** download [`dialdeck-android-1.8.0.apk`](builds/dialdeck-android-1.8.0.apk) to the phone, open it, and allow installing from that source when Android asks. Then open DialDeck, go to Settings → Sync, and enter the same URL, app password and encryption passphrase as on your desktop.

**Build it yourself:** run `android/build.sh`. It needs only Java 17+ and node; the minimal Android SDK is downloaded and checksum-verified on first run. The first build creates a signing key at `android/dialdeck-release.keystore` (plus `.pass`). **Keep both files:** Android only installs an update if it's signed with the same key. Both are git-ignored.

If your Nextcloud uses a certificate from your own CA, install that CA under Android Settings → Security → Encryption & credentials. The app trusts user-installed CAs.

## 2. Set up sync with Nextcloud (Unraid + nginx)

### On the server (once)

1. **Create an app password** in Nextcloud: *Personal settings → Security → Devices & sessions → "Create new app password"*. Name it `DialDeck`. Use this instead of your main password: it works with 2FA and can be revoked on its own.
2. **Find your WebDAV URL** in Nextcloud Files under *⚙ Files settings → WebDAV*. It looks like this:
   `https://cloud.example.com/remote.php/dav/files/YOUR_USERNAME/`
3. **Check your nginx proxy.** Run this from any machine that has `curl`:
   ```bash
   ./server/check-webdav.sh https://cloud.example.com/remote.php/dav/files/YOUR_USERNAME/ YOUR_USERNAME
   ```
   It confirms that every WebDAV method, ETag, `If-Match` conflict protection and large uploads all make it through your proxy. If anything fails, `server/nginx-nextcloud.conf` has the fix, with notes for plain nginx, SWAG and Nginx Proxy Manager.

### In each browser

Open a new tab and press `,`, or click the cloud icon. Then go to **Sync** and:

1. Turn on **Enable WebDAV sync**.
2. Enter the WebDAV URL, your username and the app password.
3. Turn on **End-to-end encryption** and choose a passphrase. This is recommended because your server is reachable from the internet. Use **the same passphrase in every browser**.
4. Click **Test connection**, then **Save & sync now**.

On the second and later browsers, the sample dials created at install are discarded as long as you haven't edited them. That way they don't get merged in as duplicates.

### What ends up on the server

```
DialDeck/
├── dialdeck.bundle        all groups, dials and settings in ONE compressed file (encrypted with E2E)
├── packs/<random>.pack    all images (thumbnails, logos, site icons) in a few packs (encrypted with E2E)
├── keyinfo.json           random salt + check value (only with E2E; contains no key)
└── snapshots/             YYYY-MM-DD.bundle, one encrypted copy per day, kept 30 days
```

**What the server can see.** With end-to-end encryption (on by default), only a handful of opaque files, their sizes and their dates. It can't see URLs, titles, group names or images, and it can't tell which sites you use. Pack names are random, and the index of which image lives in which pack is inside the encrypted bundle. Without encryption, anyone who can read your Nextcloud files can read your dials.

Older DialDeck versions (before 1.6) stored `data.json` plus one `images/<sha256>` file per image. Those hash names could reveal which sites you had, because a site's icon hashes the same for everyone. The first sync with 1.6 converts that layout to the bundle format and deletes the old files. It also leaves a stub `data.json`, so a device still running an older version stops with an error instead of writing per-item files again. Update every device.

**When sync runs:** about 4 seconds after any change, whenever a new tab opens (a cheap ETag check, at most every 30 seconds), and on a timer (every 10 minutes by default).

### Security notes

- Requests are sent **without cookies**. This avoids Nextcloud's "CSRF check failed" error when you're also logged into Nextcloud in the same browser, and it means DialDeck can't act as your web session.
- The app password is stored in the extension's local storage. That's normal for sync clients, but it's why you should use a revocable app password. With E2E on, a compromised server, or anyone reading your Nextcloud files, sees only random bytes.
- Turning encryption on later re-encrypts everything already on the server, including older snapshots, and deletes the unencrypted copies.
- E2E encryption uses PBKDF2-SHA256 with 600,000 iterations to derive an AES-256-GCM key, and every file gets a fresh IV. **If you lose the passphrase, the server copy can't be read.** Your local data is unaffected, and **Re-upload from this browser** re-creates the server copy with a new passphrase.
- The group PIN lock is a privacy screen only. Data in the browser profile isn't encrypted.
- A plain-HTTP URL is only accepted without a warning for LAN addresses.

---

## 3. Moving from Group Speed Dial

1. In Group Speed Dial, export a backup (its settings → Backup → Export).
2. In DialDeck, go to **Settings → Backup & import → Import file…** and pick that file (usually named `backup.group_speed_dial`; any file name is accepted).

The importer detects groups and dials from the JSON structure, and turns any embedded data-URL thumbnails into custom images. It generates screenshots and logos for the rest. If an export from another add-on doesn't import cleanly, export your bookmarks as HTML instead, or import a bookmark folder directly.

---

## Screenshot worker (server-side thumbnails)

Your devices act as a remote. They request screenshots, and a small worker on your server renders them with **Browserless v2** and syncs them back through Nextcloud. Phones work from anywhere, because only the worker talks to Browserless.

```
phone / browser ──(request, via Nextcloud sync)──▶ DialDeck worker ──▶ Browserless (LAN)
       ▲                                                │
       └────────────(screenshot, via Nextcloud sync)────┘
```

**Unraid:** Docker → Add Container. Use the template `server/unraid/dialdeck-worker.xml` (or enter these fields by hand):

| Field | Value |
|---|---|
| Repository | `ghcr.io/elremeithi/dialdeck-worker:latest` |
| `DAV_URL` | the same WebDAV URL as in DialDeck's Sync settings |
| `DAV_USER` / `DAV_PASSWORD` | your Nextcloud user and an **app password** |
| `DAV_FOLDER` | `DialDeck` (same as in the app) |
| `PASSPHRASE` | your DialDeck encryption passphrase |
| `BROWSERLESS_URL` | `http://192.168.1.71:3012` |
| `BROWSERLESS_TOKEN` | only if your Browserless has a `TOKEN` |

No ports or volumes are needed. With docker compose, use `server/worker/docker-compose.yml`, which reads the secrets from files. To build the image yourself: `docker build -f server/worker/Dockerfile -t dialdeck-worker .` from the repository root.

Then in DialDeck, open Settings → Thumbnails. "Screenshots are made by" should say **DialDeck server worker** (the default), and the status card should show the worker as running. **Re-capture all screenshots** asks the worker to redo every screenshot dial.

**Privacy:** the worker needs your passphrase to read requests and write screenshots, so it can read your dials. It keeps the passphrase only in its container settings on your server. On Nextcloud, everything stays encrypted, including the worker's own `worker.json` status file, which holds counts only. The worker never logs URLs.

**Note:** the first time GitHub publishes the image, it may be private. Make it public under the repo's **Packages → dialdeck-worker → Package settings → Change visibility**, or log Unraid in to `ghcr.io`.

## Releases and Firefox signing

Every push to `main` with a new version number publishes a GitHub Release (`.github/workflows/release.yml`) with the Chrome, Firefox and Android builds and their checksums. The workflow also has Mozilla sign the Firefox build through the **unlisted** (self-distributed) channel: the add-on gets Mozilla's automated review and signature, but isn't listed on addons.mozilla.org.

One-time setup for signing:
1. Sign in at [addons.mozilla.org](https://addons.mozilla.org/) and open [Manage API Keys](https://addons.mozilla.org/developers/addon/api/key/). Accept the developer agreement if asked, then **Generate new credentials**.
2. In this GitHub repo, go to **Settings → Secrets and variables → Actions → New repository secret** and add `AMO_JWT_ISSUER` (the "JWT issuer", like `user:12345:67`) and `AMO_JWT_SECRET` (the "JWT secret").
3. To sign a release that was published before the secrets existed: **Actions → Release → Run workflow**. It signs that version's Firefox build and attaches it.

Each version number can be signed only once, so bump the version for every release.

## Development

```bash
node build.mjs                                  # builds dist/chrome, dist/firefox + zip/xpi
node --test test/*.test.mjs                     # unit tests: merge logic, URL handling, WebDAV client
node tools/dev-webdav.mjs 8765 ./.dav-data      # local WebDAV server (user test / pass test), Nextcloud-style URLs
NODE_PATH=$(npm root -g) node test/e2e.mjs      # two Chromium profiles syncing via the dev server (needs Playwright)
NODE_PATH=$(npm root -g) node test/migration.mjs # v1 server layout -> bundle migration, encryption turned on later
NODE_PATH=$(npm root -g) node test/browserless.mjs # screenshot server: mock Browserless v2, ads, sync to phone, fallbacks
NODE_PATH=$(npm root -g) node test/worker.mjs  # server worker: devices request, worker renders, results sync back
python3 tools/make-icons.py extension/icons     # regenerate icons (needs Pillow)
android/build.sh                                # Android app -> dist/dialdeck-android-<version>.apk
test/android/run-http-test.sh                   # the app's native HTTP/WebDAV client, on a desktop JVM
NODE_PATH=$(npm root -g) node test/android/app-web.mjs  # the app's UI at phone size, synced with a desktop browser
```

### How it's built

```
extension/
├── background.js         context menus, thumbnail queue, capture-on-visit, sync scheduling, message API
├── newtab.html, popup.html, options.html
├── lib/
│   ├── model.js          data model + field-level last-writer-wins merge (pure, unit-tested)
│   ├── store.js          storage.local with a cross-context Web Lock (no lost writes between tabs/popup/background)
│   ├── images.js         IndexedDB, content-addressed image store
│   ├── sync.js           WebDAV sync engine (merge → images → If-Match upload → snapshot)
│   ├── webdav.js         small WebDAV client (PROPFIND parser works in service workers)
│   ├── crypto.js         optional E2E encryption
│   └── thumbs.js         screenshots (Chrome: unfocused popup window · Firefox: tabs.captureTab), logos
└── ui/                   new tab page modules (grid + DnD, dialogs, settings, search, sidebar, import/export)
```

**Data model.** Every group, dial and the settings object stores a `_ts` map of *field → last-modified time*. Merging two copies keeps the newest value of each field. Deletes are tombstones, which are purged after 90 days. Dial order uses fractional positions, so moving one dial only changes that dial's `order` field.
