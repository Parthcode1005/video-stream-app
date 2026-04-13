# Architecture Overview

## System Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     Frontend (React + Vite)              │
│  ┌──────────┐ ┌──────────┐ ┌─────────┐ ┌────────────┐  │
│  │  Login/   │ │Dashboard │ │ Upload  │ │  Video     │  │
│  │ Register  │ │          │ │         │ │  Library   │  │
│  └──────────┘ └──────────┘ └─────────┘ └────────────┘  │
│  ┌──────────┐ ┌──────────┐                              │
│  │  Video   │ │  Admin   │   AuthContext | SocketContext │
│  │  Player  │ │  Panel   │   Axios Interceptors          │
│  └──────────┘ └──────────┘                              │
└────────────┬────────────────────────┬───────────────────┘
             │ REST API (Axios)       │ WebSocket (Socket.io)
             ▼                        ▼
┌─────────────────────────────────────────────────────────┐
│                  Backend (Express.js)                     │
│                                                           │
│  ┌─────────────────────────────────────────────────────┐ │
│  │  Middleware: helmet, cors, rate-limit, auth, rbac   │ │
│  └─────────────────────────────────────────────────────┘ │
│                                                           │
│  ┌──────────┐ ┌──────────────┐ ┌──────────────────────┐ │
│  │ Auth     │ │ Video        │ │ Admin                │ │
│  │ Routes   │ │ Routes       │ │ Routes               │ │
│  │          │ │ (CRUD+Stream)│ │ (Users+Videos+Config) │ │
│  └────┬─────┘ └──────┬───────┘ └──────────┬───────────┘ │
│       │              │                     │              │
│  ┌────▼──────────────▼─────────────────────▼───────────┐ │
│  │              Controllers                             │ │
│  └────┬──────────────┬─────────────────────┬───────────┘ │
│       │              │                     │              │
│  ┌────▼────┐  ┌──────▼──────┐  ┌──────────▼───────────┐ │
│  │  User   │  │   Video     │  │   Settings            │ │
│  │  Model  │  │   Model     │  │   Model               │ │
│  └────┬────┘  └──────┬──────┘  └──────────┬───────────┘ │
│       └──────────────┼─────────────────────┘              │
│                      │                                    │
│  ┌───────────────────▼────────────────────────────────┐  │
│  │          Processing Pipeline                        │  │
│  │  FFmpeg metadata → Thumbnail → Keyframes →          │  │
│  │  Sensitivity Analysis → Faststart → DB Update       │  │
│  │  Socket.io progress events at each stage            │  │
│  └────────────────────────────────────────────────────┘  │
└──────────────────────────┬──────────────────────────────┘
                           │
                           ▼
              ┌────────────────────────┐
              │   MongoDB              │
              │   (Users, Videos,      │
              │    Settings)           │
              └────────────────────────┘
```

## Data Flow

### Upload → Process → Stream

1. **User uploads** video via multipart form → Multer saves to `uploads/` with UUID filename
2. **Metadata saved** to MongoDB (title, size, mimetype, user reference)
3. **Processing enqueued** on BullMQ (Redis) when available; otherwise processed inline on the API process for resilience
4. **FFmpeg** extracts duration, resolution, thumbnail, and keyframes
5. **Sensitivity service** analyzes each extracted frame → scores aggregated → classified as safe/flagged
6. **FFmpeg faststart** optimizes the MP4 for progressive streaming; optional **720p H.264** variant is written under `variants/`
7. **Socket.io** emits progress at each stage to the uploading user
8. **Video marked** as `completed` + `streamReady: true`; metadata cache entries invalidated
9. **Client obtains** `POST /videos/:id/stream-token` then streams via `GET /videos/:id/stream?st=...` with HTTP Range requests → 206 Partial Content

### Authentication Flow

1. User registers/logs in → server returns JWT access token (15m) + refresh token (7d)
2. Frontend stores tokens in localStorage
3. Axios interceptor attaches access token to every request
4. On 401 response → interceptor silently refreshes using refresh token
5. On refresh failure → user redirected to login

### Multi-Tenant Isolation

- Every `Video` document has an `uploadedBy` field (ObjectId → User)
- Non-admin queries automatically filter by `uploadedBy: req.user._id`
- Admin role bypasses tenant filter to see all videos
- `organisation` field allows future grouping (same org access)

## Technology Choices

| Decision | Choice | Reasoning |
|----------|--------|-----------|
| Framework | Express.js | Assignment requirement, lightweight, flexible |
| Database | MongoDB | Document model fits video metadata; `MONGODB_URI` may be Atlas, Docker, or local |
| Auth | JWT | Stateless, works across services, no session store needed |
| File Upload | Multer (disk) | Streaming-capable, handles multipart, disk storage avoids memory pressure |
| Video Processing | fluent-ffmpeg | Programmatic FFmpeg wrapper, ffmpeg-static bundles the binary |
| Real-time | Socket.io | WebSocket with polling fallback, rooms for per-user events |
| Frontend | React + Vite | Assignment requirement, fast dev server, optimized builds |
| Styling | Tailwind CSS | Utility-first, responsive, consistent design system |
| State | Context + useReducer | Sufficient for auth state and socket connection management |
