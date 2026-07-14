# Bincyclopedia 💬

A real-time web chat app (WhatsApp + Instagram vibes): sign up with an email,
claim a **unique username**, find people by username, and chat in real time.
Messages are persisted on the server in **MongoDB Atlas**.

## Stack

| Layer     | Tech                                                            |
| --------- | --------------------------------------------------------------- |
| Client    | Vite + React + TypeScript (TSX) + Tailwind CSS + Material Symbols |
| Realtime  | Native **WebSockets** (browser `WebSocket` ↔ FastAPI)           |
| Server    | **FastAPI** + Uvicorn (async)                                   |
| Database  | **MongoDB Atlas** via Motor (async driver)                      |
| Auth      | Email + password, bcrypt hashing, **JWT** sessions              |

## Why not WebSockets on Vercel?

Vercel runs the backend as **serverless functions** — short-lived, stateless,
with no persistent connection and hard execution-time limits. WebSockets need a
**long-running, stateful** process holding the socket open, so a self-hosted WS
server does **not** work reliably on Vercel.

**This project's split:**

- **Client → Vercel** (static Vite build; Vercel is great for this).
- **Server → Render** as a **Web Service** — a persistent Uvicorn process where
  native WebSockets work. Render's free tier supports this (it sleeps after
  ~15 min idle and cold-starts on the next request; connections are otherwise
  fully persistent).

---

## Project structure

```
Bincyclopedia/
├── docker-compose.yml        # local dev: mongo + server + client
├── client/                   # Vite React TSX app  →  deploy to Vercel
│   ├── src/
│   │   ├── components/        # Avatar, Icon, Sidebar, ChatWindow, NewChatModal…
│   │   ├── context/           # AuthContext, SocketContext
│   │   ├── lib/               # api.ts (REST), socket.ts (WebSocket), format.ts
│   │   ├── pages/             # Login, Signup, Chat
│   │   ├── App.tsx / main.tsx
│   │   └── types.ts
│   ├── vercel.json
│   └── .env.example
└── server/                   # FastAPI app        →  deploy to Render
    ├── app/
    │   ├── core/              # config, database (Motor), security (JWT/bcrypt)
    │   ├── models/            # document builders + serializers
    │   ├── schemas/           # Pydantic request/response DTOs
    │   ├── crud/              # raw data access (users, conversations, messages)
    │   ├── services/          # business logic (auth, user, message)
    │   ├── routers/           # HTTP endpoints (auth, users, messages)
    │   ├── ws/                # WebSocket manager + handlers + route
    │   ├── utils/             # deps (auth), objectid, avatar
    │   └── main.py            # app factory, CORS, lifespan
    ├── requirements.txt
    ├── Dockerfile
    ├── render.yaml
    ├── smoke_test.py          # in-process end-to-end test (mock Mongo)
    └── .env.example
```

The backend follows a clean layered flow: **routers → services → crud**, with
`models`/`schemas` for data shape and `utils`/`core` for cross-cutting concerns.

---

## Run locally

### Option A — Docker Compose (everything, including MongoDB)

```bash
docker compose up --build
```

- Client → http://localhost:5173
- Server → http://localhost:8000 (interactive API docs at `/docs`)
- MongoDB → localhost:27017

### Option B — run each part by hand

**1. MongoDB** — use a free [MongoDB Atlas](https://cloud.mongodb.com) cluster,
or run one locally.

**2. Server**

```bash
cd server
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # then edit MONGODB_URI + JWT_SECRET
uvicorn app.main:app --reload --port 8000
```

**3. Client**

```bash
cd client
npm install
cp .env.example .env         # VITE_API_URL=http://localhost:8000
npm run dev
```

Open http://localhost:5173, create two accounts (two browsers / an incognito
window), search each other by username, and chat in real time.

---

## Environment variables

**Server** (`server/.env`)

| Var                  | Description                                             |
| -------------------- | ------------------------------------------------------- |
| `MONGODB_URI`        | MongoDB Atlas connection string                         |
| `DB_NAME`            | Database name (default `bincyclopedia`)                 |
| `JWT_SECRET`         | Long random string (`python -c "import secrets;print(secrets.token_hex(32))"`) |
| `JWT_EXPIRE_MINUTES` | Token lifetime (default `10080` = 7 days)               |
| `CORS_ORIGINS`       | Comma-separated allowed origins (your Vercel URL + localhost) |

**Client** (`client/.env`)

| Var            | Description                                        |
| -------------- | -------------------------------------------------- |
| `VITE_API_URL` | Base URL of the server (no trailing slash). The client derives the WebSocket URL from this (`http`→`ws`, `https`→`wss`). |

---

## Deploy

### MongoDB Atlas

1. Create a free cluster.
2. **Database Access** → add a user + password.
3. **Network Access** → allow `0.0.0.0/0` (or Render's egress IPs).
4. **Connect → Drivers** → copy the connection string into `MONGODB_URI`.

### Server → Render (WebSockets ✅)

1. Push this repo to GitHub.
2. Render → **New → Web Service** (or **Blueprint** using `server/render.yaml`).
3. Root directory: `server`
   - Build: `pip install -r requirements.txt`
   - Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. Set env vars: `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGINS` (your Vercel URL).
5. Note the service URL, e.g. `https://bincyclopedia-server.onrender.com`.

### Client → Vercel

1. Vercel → **New Project** → import the repo.
2. **Root Directory:** `client` (Vercel auto-detects Vite).
3. Env var: `VITE_API_URL = https://bincyclopedia-server.onrender.com`.
4. Deploy. Then add that Vercel URL to the server's `CORS_ORIGINS` and redeploy
   the server.

> Because `VITE_API_URL` uses `https`, the client automatically connects to the
> server over `wss://` (secure WebSockets) — no extra config needed.

---

## Testing

An in-process end-to-end smoke test runs the real app against a mocked async
Mongo (no live DB needed):

```bash
cd server && .venv/bin/python -u smoke_test.py
```

It covers signup/login, duplicate + validation guards, JWT-protected routes,
user search, realtime message + typing delivery, sender echo, persistence, and
conversation listing.

---

## Features

- ✉️ Email + password signup, unique username enforced (DB unique index + checks)
- 🔑 JWT auth (stored client-side, sent on REST + WS handshake)
- 🔎 Find users by username
- 💬 Real-time **1-to-1 and group** messaging over native WebSockets
- 👥 Create group chats (name + multiple members); sender names shown in group bubbles
- 💾 Messages persisted in MongoDB and reloaded on open
- 🟢 Online/offline presence + per-conversation typing indicators
- 📱 Responsive layout (mobile shows list ⇄ chat), Material Symbols icons
- 🔁 Auto-reconnecting WebSocket with exponential backoff

### How conversations work

Both direct and group chats are the same `conversation` document (`type:
"direct" | "group"`), so messages share one pipeline:

- **Direct:** `POST /api/conversations/direct { user_id }` — get-or-create a
  1-to-1 conversation (participants stored as a sorted pair, so it's unique).
- **Group:** `POST /api/conversations/group { name, member_ids }` — the creator
  is always included as a participant.
- **Send** (WebSocket): `{ type: "message", conversationId, text }`. The server
  verifies the sender is a participant, persists the message, then fans it out
  to **every** participant (each gets the conversation serialized from their own
  perspective, so a brand-new direct chat shows the correct "other user").
- **History:** `GET /api/conversations/{id}/messages` (participants only).
