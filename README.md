# PulseWorks AI

PulseWorks AI is a local workspace dashboard for tracking tasks. It includes three labeled sample tasks. New tasks are saved in the browser for the current site origin.

## Getting started

Use Node.js 20.19+ or 22.12+ and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. To customize the display name, copy `.env.example` to `.env.local`, update `VITE_APP_NAME`, and restart Vite. Vite exposes this variable to browser code, so use it only for public configuration.

Run `npm run build` to produce `dist/` and `npm run preview` to check that build locally.

## Workspace pages

- `/tasks` is the task dashboard. `/` opens this page by default.
- `/analytics` summarizes the tasks in this browser by status.
- `/settings` controls whether to show sample tasks and offers an on-demand check of the [public GitHub Status API](https://www.githubstatus.com/api). This request uses no API key or cookies and sends no task or preference data.

When serving `dist/` on a static host, configure navigation requests for the workspace routes to fall back to `index.html`. Vite's development and preview servers already do this.

This milestone uses browser-local storage. Cloud attachments, accounts and roles, real-time collaboration, and document AI are later milestones.

## AI task auto-summarizer

Signed-in users can generate a summary and suggested next steps for any task in **Task dashboard** using the **AI summarize** action. The browser never receives an AI provider key: requests go through the authenticated backend proxy at `POST /api/ai/summarize`.

In `pulseworks-backend/.env`, set `AI_API_KEY` and optionally adjust `AI_API_URL`, `AI_MODEL`, `AI_RATE_LIMIT_MAX`, and `AI_RATE_LIMIT_WINDOW_MS`. The default limit is 10 summaries per authenticated user per hour. Restart the backend after changing environment variables.

## Getting started

Use Node.js 20.19+ or 22.12+ and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. To customize the display name, copy `.env.example` to `.env.local`, update `VITE_APP_NAME`, and restart Vite. Vite exposes this variable to browser code, so use it only for public configuration.

Run `npm run build` to produce `dist/` and `npm run preview` to check that build locally.

## Workspace pages

- `/tasks` is the task dashboard. `/` opens this page by default.
- `/analytics` summarizes the tasks in this browser by status.
- `/settings` controls whether to show sample tasks and offers an on-demand check of the [public GitHub Status API](https://www.githubstatus.com/api). This request uses no API key or cookies and sends no task or preference data.

When serving `dist/` on a static host, configure navigation requests for the workspace routes to fall back to `index.html`. Vite's development and preview servers already do this.

This milestone uses browser-local storage. Cloud attachments, accounts and roles, real-time collaboration, and document AI are later milestones.

## AI task auto-summarizer

Signed-in users can generate a summary and suggested next steps for any task in **Task dashboard** using the **AI summarize** action. The browser never receives an AI provider key: requests go through the authenticated backend proxy at `POST /api/ai/summarize`.

In `pulseworks-backend/.env`, set `AI_API_KEY` and optionally adjust `AI_API_URL`, `AI_MODEL`, `AI_RATE_LIMIT_MAX`, and `AI_RATE_LIMIT_WINDOW_MS`. The default limit is 10 summaries per authenticated user per hour. Restart the backend after changing environment variables.
