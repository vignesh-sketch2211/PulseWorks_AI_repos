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
- `POST /api/tasks/:id/attachments` — upload a `.pdf`, `.txt`, or `.md` document (`file` multipart field), extract text, chunk, embed, and store in `document_chunks`
- `POST /api/tasks/:id/attachments/ask` — ask a question (`{ question, attachmentId? }`) grounded via MongoDB Atlas `$vectorSearch`
- `DELETE /api/tasks/:id/attachments/:attachmentId` — remove attachment metadata and delete associated chunks
- `GET|POST /api/users`
- `GET|PATCH|DELETE /api/users/:id`

## MongoDB Atlas Vector Search Setup

Document chunks are stored in the `document_chunks` collection. Create a Vector Search index named `vector_index` on `document_chunks` in MongoDB Atlas with `numDimensions` matching your `EMBEDDING_DIMENSIONS` environment variable (default `1536` for `openai/text-embedding-3-small`):

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 1536,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "userId"
    },
    {
      "type": "filter",
      "path": "taskId"
    },
    {
      "type": "filter",
      "path": "attachmentId"
    }
  ]
}
```

Required AI and embedding environment variables (see `.env.example`):

- Chat: `AI_API_KEY`, optional `AI_BASE_URL` (defaults to `https://openrouter.ai/api/v1`), optional `AI_MODEL` (defaults to `openai/gpt-4o-mini`)
- Embeddings: `EMBEDDING_API_KEY`, `EMBEDDING_BASE_URL`, `EMBEDDING_MODEL`, `EMBEDDING_DIMENSIONS`

Task/user write routes accept only documented fields and return JSON validation errors.
CORS is restricted by `ALLOWED_ORIGINS` (comma-separated origins). Helmet adds secure response headers.

Example create task:

```sh
curl -X POST http://localhost:4000/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Prepare launch","priority":"High","status":"To Do"}'
```
