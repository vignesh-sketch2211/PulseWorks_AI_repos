# PulseWorks Backend

Express and Mongoose API for PulseWorks tasks and users.

## Setup

```sh
cd pulseworks-backend
npm install
cp .env.example .env
npm run dev
```

MongoDB must be running and `MONGODB_URI` must point to a valid database.

## Authentication

Set `JWT_SECRET` in `.env` to a long random value. Copy `.env.example` and restart the API. Passwords are bcrypt-hashed; sessions use a secure, HttpOnly, SameSite JWT cookie.

Public registration creates a `Member`. Promote an existing account's `role` field to `Admin` in MongoDB to grant user and task management permissions.

## API

- `GET /health`
- `GET|POST /api/tasks`
- `GET|PATCH|DELETE /api/tasks/:id`
- `GET|POST /api/users`
- `GET|PATCH|DELETE /api/users/:id`

Task/user write routes accept only documented fields and return JSON validation errors.
CORS is restricted by `ALLOWED_ORIGINS` (comma-separated origins). Helmet adds secure response headers.

Example create task:

```sh
curl -X POST http://localhost:4000/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Prepare launch","priority":"High","status":"To Do"}'
```
