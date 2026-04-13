# VideoStream — Video Upload, Sensitivity Processing & Streaming

A full-stack app for uploading videos, analyzing content sensitivity, reviewing flagged items, streaming with range requests and short-lived stream tokens, and tracking processing in real time (Socket.io). Optional **Redis** powers BullMQ job queues, metadata cache, and worker-to-browser progress events.

## Tech Stack

| Layer | Technologies |
|--------|----------------|
| **Backend** | Node.js 20, Express, Mongoose (MongoDB), Socket.io, JWT + bcrypt, BullMQ, ioredis |
| **Processing** | fluent-ffmpeg, ffmpeg-static, **NSFW.js** + TensorFlow.js (CPU, pure JS) per frame, rage-bait metadata + thumbnail-style heuristics, optional 720p H.264 variant |
| **Frontend** | React 18, Vite, Tailwind CSS, Axios, Socket.io client |
| **Containers** | Docker Compose: MongoDB 7, Redis 7, API, worker, nginx (production build of the SPA) |

Further detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md), [docs/USER_MANUAL.md](docs/USER_MANUAL.md).

---

## Prerequisites

| Path | You need |
|------|-----------|
| **Docker** | [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Compose V2) and Git |
| **Local (no Docker)** | Node.js 20+, npm, Git, MongoDB (Atlas or local). Redis recommended for queues + live worker progress (`npm run dev:worker` or `npm run dev:full`) |

---

## Quick start — Docker (full stack)

Compose starts **MongoDB**, **Redis**, the **API**, the **BullMQ worker**, and the **React app** (nginx serving the Vite build on host port **5173**). API and Socket.io listen on **5000**.

```bash
git clone https://github.com/Parthcode1005/video-stream-app.git
cd video-stream-app
cp backend/.env.example backend/.env
```

Edit **`backend/.env`** and set strong secrets (required for auth to work):

- **`JWT_SECRET`** — e.g. `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`
- **`JWT_REFRESH_SECRET`** — a second long random string

For Compose, you do **not** need a working `MONGODB_URI` or `REDIS_URL` in the file for the cluster: **`docker-compose.yml` overrides** them to the `mongo` and `redis` services. Keep or adjust other keys (e.g. `MAX_FILE_SIZE`) as you like.

```bash
docker compose up --build
```

Run in the background: `docker compose up --build -d`.

| URL | Purpose |
|-----|---------|
| http://localhost:5173 | React app (nginx) |
| http://localhost:5000 | REST API + Socket.io |
| http://localhost:5000/api/health | Health check |

**Persistence:** named volumes **`mongo_data`**, **`redis_data`**, and **`app_data`** (uploads, thumbnails, temp frames, variants at `/data` in API + worker). Stop with `Ctrl+C` or `docker compose down`. Remove containers **and** volumes (wipes DB and media): `docker compose down -v`.

**Frontend build:** the `web` image is built with `VITE_API_URL=http://localhost:5000/api` and `VITE_SOCKET_URL=http://localhost:5000` so the browser talks to the API on the host. Nginx proxies **`/thumbnails/`** to the API so library thumbnails load from port 5173.

---

## Local development (without Docker)

### 1. Clone

```bash
git clone https://github.com/Parthcode1005/video-stream-app.git
cd video-stream-app
```

### 2. Environment

```bash
cp backend/.env.example backend/.env
```

Set at least:

| Variable | Purpose |
|----------|---------|
| `MONGODB_URI` | Atlas SRV or local, e.g. `mongodb://127.0.0.1:27017/videostream` |
| `JWT_SECRET` / `JWT_REFRESH_SECRET` | Signing access and refresh tokens |
| `CLIENT_URL` | Frontend origin for CORS, e.g. `http://localhost:5173` |
| `PUBLIC_API_URL` | Base URL for stream-token links, e.g. `http://localhost:5000/api` |
| `REDIS_URL` | e.g. `redis://127.0.0.1:6379` if using Redis (`docker run -d -p 6379:6379 redis:7-alpine`) |
| `JWT_STREAM_SECRET` | Optional; short-lived video stream JWTs default to `JWT_SECRET` |

See [backend/.env.example](backend/.env.example) for the full list.

### 3. Install dependencies

```bash
npm run install:all
```

Or: `npm install` at the repo root, then `cd backend && npm install` and `cd ../frontend && npm install`.

### 4. Run

```bash
npm run dev
```

- API: http://localhost:5000  
- Frontend (Vite): http://localhost:5173  

**With Redis + worker** (recommended so processing does not block the API process):

```bash
npm run dev:full
```

Or API + Vite in one terminal and `npm run dev:worker` from the repo root in another.

If Redis is unavailable, the API **falls back to in-process** processing where possible.

### 5. Verify

- `GET http://localhost:5000/api/health`
- Open http://localhost:5173, register, upload a short video

---

## Tests

```bash
cd backend && npm test
cd ../frontend && npm test
```

---

## Project layout

```
video-stream-app/
├── docker-compose.yml      # mongo, redis, api, worker, web
├── backend/
│   ├── Dockerfile          # image for API (server.js) and worker (worker.js)
│   ├── .env.example
│   ├── server.js
│   ├── worker.js
│   ├── src/                # app, routes, controllers, services, queues, config
│   ├── tests/
│   └── uploads|thumbnails|temp|variants/   # local only; gitignored
├── frontend/
│   ├── Dockerfile          # vite build + nginx
│   ├── nginx.conf          # SPA + proxy /thumbnails → API
│   └── src/
├── docs/                   # API, architecture, assumptions, user manual
└── README.md
```

---

## Roles

| Role | Capabilities |
|------|----------------|
| **Viewer** | View library and stream |
| **Editor** | Upload, edit/delete own videos, review own flagged content |
| **Admin** | All of the above across tenants, user management, settings |

New users default to **Editor**.

---

## Documentation

- [docs/API.md](docs/API.md) — HTTP routes (upload, stream-token, review, retry, etc.)
- [docs/USER_MANUAL.md](docs/USER_MANUAL.md) — end-user flows and demo suggestions
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — components and data flow
- [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md) — trade-offs (sampling, Redis, streaming auth)

---

## License

MIT
