<div align="center">
  <img src="public/logo.png" alt="Dainikī Logo" width="88" height="88" />
  <h1>Dainikī — The Daily Journal</h1>
  <p><em>From Sanskrit <strong>Dainikī</strong> (दैनिकी) — a daily chronicle of action, reflection, and accountability.</em></p>

  <p>
    <img src="https://img.shields.io/badge/Electron-45.8-47848F?style=flat-square&logo=electron&logoColor=white" alt="Electron" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/License-MIT-d6b26e?style=flat-square" alt="MIT License" />
  </p>
</div>

---

A local-first daily journal, task planner, and personal accountability desktop workspace. Built to run completely offline with zero accounts, zero cloud sync, and crisp keyboard-first focus.

## Philosophy

Dainikī enforces three simple time-bound rules (anchored by your configurable day cutoff hour from `12:00 AM` to `03:00 AM`):

1. **Past days are sealed** — History is read-only. Tasks, completion states, timers, habits, and journal entries on past dates cannot be retroactively altered.
2. **Today is for execution** — Add tasks, check off completions, run persistent focus timers, log daily habits, and record reflections in your daily journal.
3. **Future days are for planning** — Time-block upcoming days with full task CRUD, while keeping future dates neutral on your activity heatmap and calendar.

## Screenshots

| Onboarding | Today's Log |
| :---: | :---: |
| <img src="screenshots/onboarding.png" alt="Split-screen Onboarding" width="460" /> | <img src="screenshots/today.png" alt="Today's Log" width="460" /> |

| Weekly Calendar | Resolutions |
| :---: | :---: |
| <img src="screenshots/calendar.png" alt="Weekly Time Blocking Calendar" width="460" /> | <img src="screenshots/resolutions.png" alt="Resolutions & Goals" width="460" /> |

| Growth & Habits | Reality Check |
| :---: | :---: |
| <img src="screenshots/growth-habits.png" alt="Growth and Habits" width="460" /> | <img src="screenshots/reality-check.png" alt="Reality Check" width="460" /> |

## Key Features

- **Locked Date History & Future Planning**: Enforces Past/Today/Future accountability rules across the sidebar Activity heatmap, Weekly Calendar, Today's Log, and Journal.
- **Persistent Active Timers**: Task timers track `startedAt` and `elapsedSeconds`, saving with a 300ms debounce and flushing automatically on window close.
- **Growth & Habits CRUD**: Track strengths to use, weaknesses to reduce, and daily habits with inline renaming, deletion, weekly streaks, and daily counters.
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
├── screenshots/                 # README preview screenshots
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

[MIT](LICENSE) © 2026 Utkarsh Yaduvanshi
