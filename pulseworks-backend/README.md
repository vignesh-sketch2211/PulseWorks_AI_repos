# PulseWorks Backend

Express and Mongoose API for PulseWorks tasks and users.

## Setup

```sh
cd pulseworks-backend
npm install
cp .env.example .env
npm run dev
```

MongoDB must be running (MongoDB Atlas is recommended for cloud and production) and `MONGODB_URI` must point to a valid database.

## Render Deployment

- **Root Directory:** `pulseworks-backend`
- **Build Command:** `npm ci`
- **Start Command:** `npm start`
- **Health Check Path:** `/health`

Required Render environment variables:

- `NODE_ENV=production`
- `MONGODB_URI` (MongoDB Atlas connection string — never `127.0.0.1` / `localhost`)
- `JWT_SECRET` (long random secret)
- `ALLOWED_ORIGINS=https://pulseworks-ai-repos-pulsework-main.vercel.app`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (for task attachments)
- `OPENROUTER_API_KEY` or `AI_API_KEY`, plus `AI_API_URL` and `AI_MODEL` (for AI task summarization)

## Authentication

Set `JWT_SECRET` in `.env` to a long random value. Copy `.env.example` and restart the API. Passwords are bcrypt-hashed; sessions use a `HttpOnly` JWT cookie (`SameSite=None; Secure` in production for cross-origin Vercel/Render requests).

Public registration creates a `Member`. Promote an existing account's `role` field to `Admin` in MongoDB to grant user and task management permissions.

## API

- `GET /` and `GET /health`
- `POST /api/users/register`, `POST /api/users/login`, `POST /api/users/logout`, `GET /api/users/me`
- `GET|POST /api/tasks`
- `GET|PATCH|DELETE /api/tasks/:id`
- `POST /api/tasks/:id/attachments`
- `DELETE /api/tasks/:id/attachments/:attachmentId`
- `POST /api/ai/summarize`
- `GET /api/users`, `GET|PATCH|DELETE /api/users/:id` (Admin)

Task/user write routes accept only documented fields and return JSON validation errors.
CORS is restricted by `ALLOWED_ORIGINS` (comma-separated origins). Helmet adds secure response headers.

Example create task:

```sh
curl -X POST http://localhost:4000/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Prepare launch","priority":"High","status":"To Do"}'
```
