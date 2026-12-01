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
