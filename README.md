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

This milestone uses browser-local storage. Cloud attachments, accounts and roles, real-time collaboration, and document AI are later milestones.
