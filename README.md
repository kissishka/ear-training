# Ear Training

A web app for practising musical ear training. You build **recipes** that pin down a key, mode, melody length, and which scale degrees to drill, then run them in one of four exercise modes:

- **Dictation** — hear a melody, write it on the staff.
- **Sight-singing** — read a melody, sing it back (microphone-free; self-assessed).
- **Interval recognition** — hear two notes, name the interval.
- **Scale degree** — hear a note in context, name its degree.

Attempts are logged so you can review history and keep a daily streak going.

## Architecture

```
┌──────────────────────────────┐         ┌───────────────────────────┐
│ React SPA (Vite)             │  /api   │ Hono server (tsx)         │
│ - react-router-dom           │ ──────▶ │ - cookie sessions         │
│ - zustand stores             │         │ - node:sqlite store       │
│ - tone.js (audio)            │         │ - recipes/folders/        │
│ - vexflow (notation)         │         │   attempts/streak/auth    │
│ - tonal (music theory)       │         │                           │
└──────────────────────────────┘         └───────────────────────────┘
         served by nginx in prod                bound to PORT (3001)
```

- **Frontend** — `src/`. React 18 + TypeScript, Zustand for state, VexFlow for staff rendering, Tone.js for audio, Tonal for music-theory helpers.
- **Backend** — `server/`. Hono running on `@hono/node-server`, executed directly from TypeScript by `tsx`. Persistence is SQLite via Node's built-in `node:sqlite`.
- **Modes** — `src/modes/` exposes one module per exercise type (`dictation`, `sightSinging`, `intervalRecognition`, `scaleDegree`), each implementing `run(recipe)` + `score(expected, answer)`.
- **Auth** — invite-gated signup, password-hashed users, session cookies (`SESSION_COOKIE`). All `/api/*` routes except `/api/auth/*` require a valid session.
- **Storage** — recipes, folders (groupings of recipes), attempts (per-question results), and a daily streak counter — all scoped per user.

### Routes

| Path             | Page                                |
| ---------------- | ----------------------------------- |
| `/login`         | sign in                             |
| `/signup`        | sign up (requires invite code)      |
| `/`              | home — recipes + folders + streak   |
| `/build`         | new recipe                          |
| `/build/:id`     | edit recipe                         |
| `/play/:recipeId`| run a session                       |
| `/history`       | recent attempts                     |
| `/dev/widgets`   | dev-only widget gallery (DEV build) |

### REST API

All endpoints below require an authenticated session cookie except `/api/auth/*`.

```
POST   /api/auth/signup           # body: { email, username, password, inviteCode }
POST   /api/auth/login            # body: { emailOrUsername, password }
POST   /api/auth/logout
GET    /api/auth/me

GET    /api/recipes
GET    /api/recipes/:id
PUT    /api/recipes/:id
DELETE /api/recipes/:id

GET    /api/folders
GET    /api/folders/:id
PUT    /api/folders/:id
DELETE /api/folders/:id

POST   /api/attempts
GET    /api/attempts/recent?n=50
GET    /api/attempts/by-recipe/:recipeId

GET    /api/streak
POST   /api/streak/tick           # body: { today: "YYYY-MM-DD" }
```

## Prerequisites

- **Node.js 24+** (the Dockerfiles pin `node:24-alpine`; older versions are missing `node:sqlite`).
- **npm** (ships with Node).
- Optional: **Docker** + **Docker Compose** for the production-image smoke test.

## Setup from scratch

```bash
git clone <this-repo> ear-training
cd ear-training
npm install
```

Create a local data dir for the SQLite file (the dev server defaults to `data/ear-training.db`):

```bash
mkdir -p data
```

### Environment variables

| Variable                    | Default                    | Purpose                                                                 |
| --------------------------- | -------------------------- | ----------------------------------------------------------------------- |
| `PORT`                      | `3001`                     | Server listen port.                                                     |
| `EAR_TRAINING_DB`           | `data/ear-training.db`     | SQLite file path. Created on first boot.                                |
| `EAR_TRAINING_INVITE_CODE`  | *(unset → signup disabled)*| Shared secret required by `/api/auth/signup`. Set this to allow signup. |
| `NODE_ENV`                  | —                          | Set to `production` to mark session cookies `Secure`.                   |

To allow yourself to create the first account:

```bash
export EAR_TRAINING_INVITE_CODE=letmein
```

## Run in development

The dev script runs the API server and the Vite dev server concurrently:

```bash
npm run dev
```

- API → `http://localhost:3001`
- Web → `http://localhost:5173` (Vite proxies `/api` → `:3001`)

Open the web URL, hit `/signup`, enter the invite code, and you're in.

Other useful scripts:

```bash
npm run dev:server     # API only (tsx watch)
npm run dev:client     # Vite only
npm run lint           # ESLint
npm test               # Vitest run-once
npm run test:watch     # Vitest watch mode
npm run test:coverage  # Vitest + V8 coverage
```

## Build for production

```bash
npm run build          # tsc -b && vite build → ./dist
npm run preview        # serve ./dist locally on Vite's preview server
npm run server         # run the API (no watch)
```

In production you serve `dist/` from any static host and run `npm run server` for the API. The bundled docker-compose setup does both.

## Run via Docker (production-image smoke test)

The Dockerfiles build the same images that ship to Kubernetes. From the project root:

```bash
docker compose up --build
# open http://localhost:8080
```

- `web` (nginx) serves the built SPA on port `8080` and proxies `/api/*` to the `api` service.
- `api` (node:24-alpine + tsx) runs the Hono server with a persistent `ear-data` volume mounted at `/data`.

To enable signup in the compose stack, add `EAR_TRAINING_INVITE_CODE` to the `api` service's environment in `docker-compose.yml`.

## Kubernetes

Manifests live in `k8s/` (kustomize layout). The expected shape:

- `namespace.yaml` — target namespace.
- `pvc.yaml` — persistent volume claim for `/data`.
- `api-deployment.yaml` / `api-service.yaml` — backend pod + ClusterIP.
- `web-deployment.yaml` / `web-service.yaml` — nginx pod + ClusterIP.
- `ingress.yaml` — external routing.
- `kustomization.yaml` — ties them together.

Apply with:

```bash
kubectl apply -k k8s/
```

You'll need to publish the two images (`Dockerfile.api`, `Dockerfile.web`) to a registry your cluster can pull from and update the deployment specs accordingly.

## Project layout

```
server/                 # Hono API + SQLite store + auth
  app.ts                # route definitions
  db.ts                 # node:sqlite-backed Store
  auth.ts               # password hashing, session cookies, requireAuth
  index.ts              # bootstraps Store + serve()
src/
  routes/               # react-router pages (Home, Builder, Session, History, Login, Signup…)
  components/           # shared UI (RecipeCard, StaffAnswerInterface, StreakBadge…)
  modes/                # one module per exercise mode (dictation, sightSinging, …)
  music/                # theory helpers — scales, intervals, melody generator, RNG
  audio/                # Tone.js wrappers — cadence, synth, player
  store/                # Zustand stores (auth, recipes, folders, …)
  db/                   # client-side fetch helpers calling /api
  types/                # shared TS types (recipe, folder, attempt, melody, note)
k8s/                    # kustomize manifests
Dockerfile.api          # backend image
Dockerfile.web          # nginx + built SPA
docker-compose.yml      # local production smoke test
nginx.conf              # SPA + /api proxy config used by Dockerfile.web
vite.config.ts          # dev server proxy /api → :3001
```

## Testing

Vitest + Testing Library, jsdom environment. The setup file is `src/test-setup.ts`. Hot test paths live under `tests/routes/` (notably `sessionPage.test.tsx`).

```bash
npm test                 # run once
npm run test:watch       # watch mode
npm run test:coverage    # coverage report (V8) into ./coverage
```

## License

[MIT](./LICENSE) — free to use, modify, and distribute.
