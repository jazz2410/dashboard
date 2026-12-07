# Ember dashboard

A Svelte 5 + Tailwind CSS dashboard in black, orange and grey, with three independent app cards: **Weather & wear**, **To-Dos**, and **File Browser**. A small Node server provides the To-Dos API and a persistent SQLite database.

## Requirements

Use **Node.js 22.13 or newer** (a current Node 24 LTS installation is recommended). SQLite is built into Node; no separate database service, native addon, API key or database setup is required. Older supported Node releases may print an experimental SQLite notice.

## Run locally

From the cloned repository:

```sh
npm ci
npm run dev
```

Open `http://localhost:5173`. Development runs the Node API and Vite together on one port. Vite provides frontend hot reload. Changes to files under `server/` require stopping the process with Ctrl+C and running `npm run dev` again. Both the API and frontend are required—running Vite alone will not provide the To-Dos API.

Node's built-in `--watch` is intentionally not used: with this Vite integration it can repeatedly restart during startup on Node 22.13, preventing the server from listening. The SQLite experimental notice on older Node versions is only a warning; do not suppress it as a fix for a restart loop.

For the built application:

```sh
npm run build
npm start
```

`npm start` now runs the Node application server, **not Vite preview**. It serves the built `dist/` assets and the same To-Dos API.

In this container the checkout is `/opt/data/repos/dashboard`, and the default listener is `127.0.0.1:5173` (loopback only). `HOST` and `PORT` environment variables can override the address. No VPS ports, domain or reverse-proxy settings have been changed.

**Security:** this is a single-user application without authentication, now with access to files in the server user’s home directory. Keep it on localhost or behind an SSH tunnel. Do not expose it to an untrusted network or the internet; add authentication and HTTPS before network deployment. Origin and Host checks are defense in depth, not a substitute for authentication.

## File Browser app

- Opens at **`~`**, meaning the home directory of the user running the Node server. On your laptop, that is your laptop account’s home; in the container, it is the container runtime account’s home—not the VPS host’s filesystem.
- Lists real files and folders, with folder navigation, breadcrumbs, Home/Up/Back/Forward/Refresh controls, and an optional hidden-files toggle.
- Supports creating new folders and new files, with optional initial text. Existing files are never overwritten. Editing, renaming and deleting existing files are not included.
- Shows plain-text previews (up to 64 KiB). HTML and scripts are displayed as text, never executed; binary files do not get a text preview.
- Navigation is restricted to the configured root. Symbolic links are shown but cannot be followed; path traversal and creation through links are blocked.
- Listings are capped at 1,000 entries, with a truncation notice. Names must be a single safe filename; platform-reserved names and directory separators are rejected.

Set `FILES_ROOT` to an **existing directory** to choose a different root. It does not change `~` on your operating system; it only changes what this app is allowed to browse. File operations run with the Node process’s permissions. Newly created files are real filesystem entries, not SQLite records.

Linux uses descriptor-anchored directory access when procfs is available. The portable fallback validates each directory component, rejects symbolic links/junctions and verifies resolved paths stay within the root. This is a private file-management tool for a trusted local filesystem, not a sandbox against another local process concurrently replacing folders.

The file API only accepts loopback HTTP hostnames by default. Deliberate private proxy/network setups can configure `FILES_ALLOWED_HOSTS` as a comma-separated hostname allowlist, alongside `HOST` for the listener. Neither setting adds authentication. Keep the application private until authentication is implemented.

File API: `GET /api/files?path=/`, `GET /api/files/preview?path=/notes.txt`, and `POST /api/files` with `{ "path": "/", "name": "notes.txt", "kind": "file", "content": "Optional initial text" }`. Use `"kind": "directory"` to create a folder, and `hidden=1` to include dotfiles in listings. Paths are virtual, relative to the configured root; `/` means `~` inside this app.

## To-Dos app

- **Description:** required; whitespace-only descriptions are rejected. Maximum 2,000 characters.
- **Finish date:** optional; enter and view it as **dd/mm/yyyy**, or use the calendar button. The API/database retain ISO `YYYY-MM-DD` dates with no time-zone conversion. Invalid calendar dates are rejected before saving.
- Every new task starts **In progress**. Use its checkbox to mark it **Done**, or uncheck it to return to **In progress**. These are the only statuses.
- The trash button opens a confirmation. **Delete permanently** executes a SQL `DELETE` and removes the database row; there is no archived or soft-deleted task state. This is not a promise of forensic erasure from backups or SQLite journal history.
- Tasks survive browser reloads and server restarts. Failed saves/deletes show an error instead of falsely confirming success.

### Database and persistence

The database is created automatically at `data/dashboard.sqlite`, relative to the repository. In this container its default absolute path is `/opt/data/repos/dashboard/data/dashboard.sqlite`, on the persistent `/opt/data` mount. The database and its SQLite journal files are excluded from Git.

Set `DATABASE_PATH` to choose another file location. Keep it outside `dist/` and `public/`; these are web asset directories. Stop the application before copying its `data/` folder for a simple backup.

**Each running installation has its own database.** Your laptop's test tasks are separate from the container's tasks. `git pull` updates code, not task data. Browsers pointed at the same running server share that server's tasks; browser localStorage is not used for To-Dos.

### API

- `GET /api/todos` → `{ "todos": [...] }`
- `POST /api/todos` with `{ "description": "Read a chapter", "finishDate": null }` → `201`, `{ "todo": ... }`
- `PATCH /api/todos/:id` with `{ "status": "Done" }` or `{ "status": "In progress" }`
- `DELETE /api/todos/:id` → `204`; requesting deletion again returns `404`

Mutations with a body require `Content-Type: application/json`. The server validates fields, dates, status values, and request size, uses bound SQL parameters, and rejects cross-origin mutations. Production static serving is limited to the built assets, and development serving blocks database files and server source.

## Weather app

- Search for a city and explicitly select a match; no guessed location or geolocation permission.
- Fetches real current and daily forecast data from Open-Meteo, plus six upcoming hourly temperatures.
- Shows today's high/low, rain probability, current wind and daily UV index, in the chosen city's time zone.
- Clothing rules use current feels-like temperature, today's rain probability and UV, plus current wind. Rules are general suggestions, not all-day guarantees or severe-weather alerts.
- Celsius/Fahrenheit and city persist only in browser localStorage; weather does not use the SQLite database.
- Includes loading, no-results, network timeout, refresh and retry states. No fabricated weather fallback.
- Refresh manually to update data; reloading also fetches fresh data.
- City queries and chosen coordinates are sent to Open-Meteo. The app does not track GPS location. Google Fonts loads the optional typefaces; system fallbacks work if blocked.
- Data attribution: Open-Meteo (`https://open-meteo.com/`). Check its licensing and usage terms before commercial deployment.

## Structure

- `src/App.svelte`: dashboard shell and card layout
- `src/apps/WeatherApp.svelte`: weather app and data loading
- `src/apps/TodosApp.svelte`: task form, statuses, deletion confirmation and API integration
- `src/apps/FileBrowserApp.svelte`: filesystem navigation, creation forms and safe text previews
- `src/lib/dates.js`: display-date validation and ISO conversion
- `src/lib/weather.js`: deterministic clothing recommendation rules
- `src/style.css`: Tailwind theme tokens, base styles and reusable component treatments
- `server/index.js`: development/built-app entry point
- `server/app.js`: HTTP API, request validation, Vite integration and static serving
- `server/todos-store.js`: SQLite schema, bound statements and persistence
- `server/files-service.js`: scoped filesystem listing, creation, preview and boundary checks

## Styling with Tailwind CSS

Tailwind CSS v4 is compiled through `@tailwindcss/vite`—no CDN or runtime CSS generation. Layout uses utility classes directly in Svelte templates; shared controls use `@apply` in the components layer.

The `@theme` block in `src/style.css` defines the existing palette and fonts, including `bg-surface`, `text-accent`, `border-line`, `font-body` and `font-display`. Named responsive variants (`wide`, `compact`, `tablet`, `mobile`) preserve the established breakpoints. The two apps stack below 1,191px so their forms remain usable. Preflight is intentionally omitted to retain the established appearance and base styles.

Add additional Svelte app components inside the `.app-grid` in `App.svelte`.

## Verification

```sh
npm test
npm run build
npx playwright install chromium
npx playwright test
```

In this container use the writable browser cache for the last two commands:

```sh
PLAYWRIGHT_BROWSERS_PATH=/opt/data/cache/playwright npx playwright install chromium
PLAYWRIGHT_BROWSERS_PATH=/opt/data/cache/playwright npx playwright test
```

Unit/integration tests cover task validation, dates, status constraints, persistence across database reopen, physical row deletion, SQL input safety, the HTTP API, origin/body guards, static-file boundaries, weather advice and Tailwind wiring.

Browser tests start a separate server on port 5180 with an isolated in-memory test database and temporary filesystem root; they do not modify personal tasks or files. They cover adding dated/undated tasks, required descriptions, persistence across reloads, marking/reopening tasks, canceling/confirming deletion, network failures, weather behavior, and responsive/screenshot checks. Weather tests use the real API and require internet access. Screenshot baselines are platform-specific Linux captures.
