# Dainikī — The daily journal

A local-first daily journal, task planner, and personal accountability workspace built with Electron, React, TypeScript, Vite, and Tailwind CSS.

## Key Features

- **Locked Date History & Future-Only Planning**: Enforces accountability rules based on a configurable day cutoff hour (`12:00 AM` – `03:00 AM`). Past days are read-only, today's plan is locked for execution (checkboxes, timers, habits, and journal entries), and future days allow full task planning.
- **Persistent Active Timers**: Task timers track `startedAt` and `elapsedSeconds`, saving with a 300ms debounce and flushing automatically on window close.
- **Growth & Habits Tracking**: Track strengths, weaknesses, and daily habits with inline editing, deletion, weekly streaks, and daily counters.
- **Local-First JSON Storage**: Persists workspace data locally in `dainiki-data.json`, with support for moving the storage directory to another drive, exporting/importing JSON backups, and live OS theme detection (`System`, `Obsidian Dark`, `Light Minimal`).
- **Desktop Experience**: Custom launch splash screen, 50/50 split-screen first-run onboarding, and a viewport-locked Welcome view.

## Tech Stack

- **Desktop**: Electron, `electron-builder`
- **Frontend**: React 19, TypeScript, Tailwind CSS v4
- **Build & Tooling**: Vite 8, `concurrently`, `wait-on`

## Project Structure

```text
dainiki/
├── build/
│   └── icon.png                 # Desktop app & installer icon
├── electron/
│   ├── main.ts                  # Electron main process, IPC, file persistence, nativeTheme
│   └── preload.ts               # Secure contextBridge API (window.dainikiAPI)
├── public/
│   └── logo.png                 # App logo & favicon
├── scripts/
│   └── run-electron-dev.mjs     # Electron dev runner
├── src/
│   ├── utils/
│   │   └── dateRules.ts         # Accountability date & Past/Today/Future phase helpers
│   ├── App.tsx                  # Main application, SplashScreen, ProfileSetup, Welcome, Views
│   ├── Settings.tsx             # Preferences, storage location management, JSON backup/restore
│   ├── workspace-data.ts        # Types, snapshot validation, localStorage fallback
│   ├── index.css                # Tailwind CSS v4 theme & base styles
│   ├── main.tsx                 # React entrypoint
│   └── vite-env.d.ts            # Vite & Electron API type declarations
├── index.html
├── package.json
├── tsconfig.json
├── tsconfig.electron.json
├── vite.config.ts
└── LICENSE
```

## Local Setup

```bash
# Install dependencies
npm install

# Run in Electron development mode (Vite + Electron)
npm run electron:dev

# Build Windows installer (.exe)
npm run electron:build
```

## License

[MIT](LICENSE)
