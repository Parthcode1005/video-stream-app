# API Documentation

Base URL: `http://localhost:5000/api`

All protected endpoints require the `Authorization: Bearer <token>` header.

---

## Auth Routes

### POST /auth/register

Create a new user account.

**Request Body:**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "securepass123",
  "organisation": "Acme Inc"
}
```

**Response (201):**
```json
{
  "success": true,
  "user": { "_id": "...", "name": "John Doe", "email": "john@example.com", "role": "editor", "organisation": "Acme Inc" },
  "accessToken": "eyJhbG...",
  "refreshToken": "eyJhbG..."
}
```

### POST /auth/login

**Request Body:**
```json
{
  "email": "john@example.com",
  "password": "securepass123"
}
```

**Response (200):** Same shape as register.

### POST /auth/refresh

**Request Body:**
```json
{ "refreshToken": "eyJhbG..." }
```

**Response (200):**
```json
{ "success": true, "accessToken": "...", "refreshToken": "..." }
```

### GET /auth/me

Returns the authenticated user's profile. Requires auth header.

**Response (200):**
```json
{ "success": true, "user": { "_id": "...", "name": "...", "email": "...", "role": "editor" } }
```

---

## Video Routes (require authentication)

### POST /videos/upload

Upload a video file. Requires `editor` or `admin` role.

**Request:** `multipart/form-data`
- `video` (file, required) - Video file (MP4, WebM, MOV, AVI, max 500MB)
- `title` (string, optional) — defaults to the uploaded file’s original name if omitted
- `description` (string, optional)
- `categories` (string, optional) - JSON array of tags, e.g. `["tutorial","demo"]`, max 15

**Response (201):**
```json
{
  "success": true,
  "video": { "_id": "...", "title": "...", "status": "processing", "sensitivity": { "classification": "pending" } }
}
```

### GET /videos

List videos for the authenticated user (admin sees all).

**Query Parameters:**
- `status` - Filter by: `uploading`, `processing`, `completed`, `failed`
- `sensitivity` - Filter by: `safe`, `flagged`, `pending`
- `search` - Search by title (case-insensitive)
- `sortBy` - Sort field and order, e.g. `createdAt:desc`, `size:asc`, `title:asc`
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 12)
- `category` - Filter by tag (case-insensitive exact match)

**Response (200):**
```json
{
  "success": true,
  "videos": [...],
  "total": 42,
  "page": 1,
  "totalPages": 4
}
```

### GET /videos/stats

Aggregate counts for the current user (admin: all videos). Same tenant scoping as `GET /videos`.

**Response (200):**
```json
{
  "success": true,
  "stats": {
    "total": 42,
    "processing": 2,
    "safe": 35,
    "flagged": 4,
    "pending": 1
  }
}
```

### GET /videos/:id

Get a single video's metadata.

### POST /videos/:id/stream-token

Issue a **short-lived** stream JWT for use in `<video src>`. Requires normal auth header.

**Response (200):**
```json
{
  "success": true,
  "url": "http://localhost:5000/api/videos/<id>/stream?st=<streamJwt>",
  "expiresAt": "2026-04-13T12:00:00.000Z"
}
```

### GET /videos/:id/stream

Stream the video file using HTTP range requests.

**Auth (one of):**
- `Authorization: Bearer <accessJwt>`
- `?st=<streamJwt>` from `POST /videos/:id/stream-token`
- `?token=<accessJwt>` (legacy; prefer `st`)

**Query:**
- `quality` - optional `720p` to serve transcoded variant when available

**Headers supported:**
- `Range: bytes=0-1048575` - Request specific byte range

**Response (206 Partial Content):**
- `Content-Range: bytes 0-1048575/5242880`
- `Accept-Ranges: bytes`
- `Content-Length: 1048576`
- `Content-Type: video/mp4`

### PATCH /videos/:id/review

Content review actions. Requires `editor` or `admin` (editors may review **their own** uploads; admins may review any).

**Request Body:**
```json
{ "action": "approve" }
```
or `{ "action": "reject" }` (deletes video and files), or `{ "action": "override", "classification": "safe" | "flagged" }`.

### POST /videos/:id/retry

Re-enqueue processing for a **failed** video. Owner or admin.

### PATCH /videos/:id

Update video metadata. Owner or admin only.

**Request Body:**
```json
{ "title": "Updated Title", "description": "Updated description", "categories": ["tag1","tag2"] }
```

### DELETE /videos/:id

Delete a video and its files. Owner or admin only.

---

## Admin Routes (require `admin` role)

### GET /admin/users

List all users with pagination.

### PATCH /admin/users/:id/role

Change a user's role.

**Request Body:**
```json
{ "role": "viewer" }
```

### GET /admin/videos

List all videos across all tenants.

### DELETE /admin/videos/:id

Delete any video.

### GET /admin/settings

Get system settings (max file size, sensitivity thresholds).

### PATCH /admin/settings

Update system settings.

**Request Body:**
```json
{ "maxFileSize": 524288000, "sensitivityThreshold": 0.6, "averageThreshold": 0.4 }
```

---

## Socket.io Events

Connect to `http://localhost:5000` and emit `join` with the user ID.

### Server → Client Events

| Event | Payload | Description |
|-------|---------|-------------|
| `video:processing-progress` | `{ videoId, progress, stage }` | Real-time progress update (0-100%) |
| `video:processing-complete` | `{ videoId, classification, score }` | Processing finished |
| `video:processing-error` | `{ videoId, error }` | Processing failed |

---

## Error Responses

All errors follow this format:

```json
{
  "success": false,
  "message": "Human-readable error message"
}
```

Common status codes: `400` (validation), `401` (unauthorized), `403` (forbidden), `404` (not found), `409` (conflict), `413` (file too large), `429` (rate limited), `500` (server error).
