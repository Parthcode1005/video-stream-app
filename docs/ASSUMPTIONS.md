# Design Decisions and Assumptions

## Sensitivity Analysis

- **Approach:** Each extracted frame is classified with **NSFW.js** (MobileNet-based model via `@tensorflow/tfjs` CPU backend—pure JS, no native bindings). Adult-oriented signals use the same aggregate rule as before: max unsafe (porn + sexy + hentai) **> 0.6** or average unsafe **> 0.4** ⇒ **flagged** (defaults; **Admin → Settings** can override `sensitivityThreshold` / `averageThreshold`, which the pipeline reads from MongoDB when aggregating scores)
- **Rage-bait / sensational content:** In addition to NSFW scores, the pipeline scores (1) **title and description** for common clickbait/rage patterns and shouty formatting, and (2) a **per-frame “loud” thumbnail palette** heuristic (high saturation + warm/red-heavy frames). Strong metadata hits, strong frame hits, or a combined threshold can mark the video **flagged** for human review even when NSFW scores are low. This is intentionally conservative and imperfect—treat it as a triage aid, not ground truth
- **TensorFlow.js:** The backend uses **`@tensorflow/tfjs`** with the **CPU** backend for cross-platform installs (notably Windows without `@tensorflow/tfjs-node` native binaries). Inference is slower than a native Node binding but avoids EPERM/build-tool issues. Frames are decoded with `decodeJpeg` / `decodePng` (FFmpeg outputs JPEG). The code throws a clear error if TensorFlow.js fails to load
- **Frame sampling cap:** Frames are sampled at an adaptive interval so long videos do not exceed a capped number of analysis frames—see `processing.service.js` for the current cap

## File Storage

- **Local disk storage** in `backend/uploads/` — simple for development and single-server deployment
- **UUID filenames** prevent path traversal attacks and name collisions; original filenames stored in database only
- **500MB limit** — configurable via `MAX_FILE_SIZE` environment variable and admin settings

## Authentication

- **Access token lifetime: 15 minutes** — short-lived for security
- **Refresh token lifetime: 7 days** — balances UX (stay logged in) with security
- **localStorage storage** — chosen over httpOnly cookies for simpler cross-origin handling with the separate frontend/backend servers. In production, httpOnly cookies would be more secure
- **Password requirements:** Minimum 6 characters, hashed with bcrypt (12 salt rounds)

## Multi-Tenancy

- **Query-level isolation** — all video queries for non-admin users are scoped to `uploadedBy: req.user._id`
- **Organisation field** is stored but not enforced for cross-user access within an org (future enhancement)
- **Admin bypass** — admin role sees all data across all tenants

## RBAC

- **Default role: Editor** — new users can upload immediately, reducing onboarding friction
- **Three-tier model:** Viewer (read-only) → Editor (CRUD own content) → Admin (full system access)
- **Middleware-based:** Role checks happen at the route level, not in controllers, for clean separation

## Video Streaming

- **HTTP Range Requests (206 Partial Content)** — standard approach that works with HTML5 video elements
- **FFmpeg faststart** (`-movflags +faststart`) — moves the moov atom to the beginning of MP4 files for progressive playback without downloading the entire file
- **Short-lived stream tokens** — `POST /videos/:id/stream-token` returns a URL with `?st=<jwt>` signed with `JWT_STREAM_SECRET` (defaults to `JWT_SECRET`) and short TTL (`JWT_STREAM_EXPIRES_IN`, default `5m`). This avoids putting long-lived access tokens in URLs and matches how browsers load `<video src>` without custom headers. Legacy `?token=<accessJwt>` is still accepted on the stream route for tooling/tests
- **720p variant** — After analysis, the worker attempts an H.264 720p transcode for a second “quality ladder” rung; failures are non-fatal and logged in `processingLogs`

## Redis, Queues, and Caching

- **Redis** is used for **BullMQ** (`video-processing` queue) and optional **metadata cache** (`video:meta:<id>` keys with TTL). If Redis is unavailable at enqueue time, the API **falls back to inline processing** so local dev without Docker still works
- **Worker process** — `backend/worker.js` runs BullMQ consumers separately from the HTTP server so FFmpeg/ML work does not block API request latency. Run `npm run dev:worker` from `backend/` or `npm run dev:full` from the repo root alongside Redis
- **Thumbnail HTTP caching** — `GET /thumbnails/*` responses include `Cache-Control: public, max-age=3600` for efficient browser caching

## Content Review and Categories

- **Review workflow** — ML `flagged` sets `review.state = pending_review`. Editors may approve/reject **their own** flagged items; admins may review any. **Approve** forces display classification to `safe`; **reject** deletes files and the document; **override** sets reviewer-driven classification
- **Categories** — Up to 15 string tags per video, indexed for filtering (`GET /videos?category=...`)

## Failure Modes

- **Redis down:** enqueue falls back to inline `processVideo`; cache reads/writes are best-effort no-ops
- **Worker not running:** jobs remain queued until a worker connects (or use inline fallback above)

## Real-Time Updates

- **Socket.io rooms** — each user joins `user:<userId>` room on connect; processing events are emitted only to the uploading user
- **Worker bridge** — when FFmpeg runs in the separate BullMQ worker, progress events are published to Redis (`video:streamapp:events`) and the API process forwards them to Socket.io so the browser still receives `video:processing-*` events
- **Progress granularity:** Stages with percentage updates from metadata through keyframes, analysis, transcode, and finalize

## Deployment Considerations

- **Backend on Render.com** — free tier supports Node.js with disk storage (note: disk is ephemeral on free tier; uploads may be lost on redeploy)
- **Frontend on Vercel** — static build deployment, auto-deploys from GitHub
- **MongoDB** — `MONGODB_URI` can point to Atlas, a local `mongod`, Docker Compose, etc. Atlas free M0 is a common choice (512MB storage limit)

## Trade-offs

| Trade-off | Decision | Alternative |
|-----------|----------|-------------|
| Sensitivity accuracy vs. install complexity | NSFW.js + TensorFlow.js (CPU, pure JS) | `@tensorflow/tfjs-node` (faster, native install pain on Windows) or pure heuristics only |
| Token storage security | localStorage | httpOnly cookies (more secure, harder CORS) |
| File storage scalability | Local disk | AWS S3 / Google Cloud Storage (cost, complexity) |
| Default user role | Editor (can upload) | Viewer (requires admin promotion) |
| Video format support | MP4, WebM, MOV, AVI | More formats via FFmpeg transcoding |
