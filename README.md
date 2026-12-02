<div align="center">
  <img src="frontend/public/favicon.svg" alt="Workverse logo" width="72" />
  <h1>Workverse</h1>
  <p><strong>Find the right people. Build the right work.</strong></p>
  <p>A local-first freelance marketplace and project collaboration workspace connecting clients with independent professionals.</p>
  <p>
    <a href="#-overview">Overview</a> ·
    <a href="#-features">Features</a> ·
    <a href="#-getting-started">Getting started</a> ·
    <a href="#-documentation">Documentation</a>
  </p>
  <p>
    <a href="https://github.com/rasesh13/freelance-project-axlero/actions/workflows/ci.yml"><img src="https://github.com/rasesh13/freelance-project-axlero/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
    <img src="https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white" alt="Node 22+">
    <img src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white" alt="React 19">
    <img src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white" alt="Vite 8">
    <img src="https://img.shields.io/badge/Express-5-222222?logo=express&logoColor=white" alt="Express 5">
    <img src="https://img.shields.io/badge/SQLite-WAL-0B6689?logo=sqlite&logoColor=white" alt="SQLite">
  </p>
</div>

![Workverse visual](frontend/public/images/hero-architecture-final.jpg)

> **Project note:** Workverse is a local-first demonstration application. Marketplace and workspace records are persisted in SQLite. Billing and checkout flows are simulated: the application does not process real payments, hold escrow funds, or make payouts.

## 📌 Overview

Workverse brings the key stages of freelance work into one interface. Clients can publish projects, discover talent, review proposals, and coordinate delivery. Freelancers can build a profile, find opportunities, submit proposals, and manage awarded work. Both sides can use shared workspace features to communicate and follow project progress.

The repository contains a React single-page application, an Express REST API, and a SQLite database. The frontend communicates with the backend through `/api` endpoints. Authentication uses JSON Web Tokens (JWT), while backend authorization checks protect account- and project-specific operations.

## ✨ Features

### Talent discovery and profiles
- Browse freelancer profiles and explore skills, professional titles, availability, and profile information.
- Search and filter talent and project listings.
- View individual freelancer profile pages.
- Update account/profile details and manage profile imagery.
- Use generated avatar artwork or upload a JPEG, PNG, or WebP profile photo (maximum 2 MB, subject to backend validation).

### Project marketplace
- Publish and browse project opportunities.
- View project details and project status.
- Save/bookmark relevant listings.
- Submit proposals and review proposal status.
- Support client/freelancer role-aware actions and ownership checks.

### Contracts and project workspace
- View contracts and update supported contract information.
- Organize work with Kanban tasks and workflow columns.
- Track time entries and project progress.
- Manage project team members.
- Exchange messages and access project-related files.
- Record milestone/payment and dispute information supported by the application.

### Account and platform experience
- Register and sign in with JWT-based authentication.
- Separate client and freelancer account roles.
- Manage user settings and notifications.
- Search platform content and browse resources.
- Review wallet and finance-related records.
- Export workspace and finance data through supported API endpoints.
- View audit-log records and system/health information.
- Use keyboard search/navigation shortcuts (`Ctrl`/`Cmd` + `K`).
- Responsive React interface with motion, icons, and Progressive Web App (PWA) assets.

### Demo billing boundary
- Pricing plans and subscription-related screens are available.
- Checkout and receipts are simulated and stored as demo records.
- No payment gateway is configured; no real card charge, escrow custody, or freelancer payout occurs.

## 🧰 Technology stack

| Layer | Technologies | Responsibility |
|---|---|---|
| Frontend | React 19, Vite 8, JavaScript | Single-page user interface and development/build tooling |
| Styling and UI | Tailwind CSS 4, Lucide React | Styling, layout, and iconography |
| Motion and visuals | GSAP, Three.js | Interface animation and visual elements |
| Backend | Node.js 22+, Express 5 | REST API, middleware, validation and application logic |
| Authentication | JSON Web Token, bcryptjs | Signed access tokens and password hashing |
| Database | SQLite (`node:sqlite`) | Persistent application data with WAL mode and foreign keys |
| Supporting packages | CORS, dotenv | Cross-origin configuration and environment loading |
| Quality checks | Node test scripts, ESLint, GitHub Actions | API/database checks, frontend lint/build and CI verification |

## 🏗️ Architecture

```mermaid
flowchart TD
    Visitor[Client or freelancer] --> Browser[React 19 application]
    Browser -->|HTTP requests /api| Server[Express 5 REST API]
    Server --> Middleware[CORS · JSON · security headers · rate limiting]
    Middleware --> Auth[JWT authentication and role/ownership checks]
    Auth --> Services[Marketplace and workspace routes]
    Services --> DB[(SQLite database · WAL mode)]
    Services --> Avatar[Avatar and profile-photo utilities]
    Server --> Docs[API docs and OpenAPI specification]
```

### Request lifecycle
1. A user interacts with the React application.
2. The frontend API client sends a request to the backend under `/api`.
3. Express applies configured middleware, including CORS, JSON parsing, security headers, and request logging.
4. Protected routes validate the bearer token and apply the relevant authorization/ownership checks.
5. The backend reads or writes application records in SQLite and returns JSON to the client.

### Data persistence
- SQLite is initialized by `backend/db.js`.
- The database is configured to use Write-Ahead Logging (WAL) mode and foreign-key enforcement.
- By default, the database file is `backend/database.sqlite`.
- Set `WORKVERSE_DB_PATH` to use a different database file path.
- Profile-photo and other user-generated records are managed by backend routes and database logic.

## 📁 Repository structure

```text
freelance-project-axlero/
├── .github/
│   └── workflows/
│       └── ci.yml                 # GitHub Actions verification workflow
├── backend/
│   ├── .env.example               # Backend environment template
│   ├── avatar.js                  # Avatar generation and profile-photo helpers
│   ├── backup.js                  # SQLite backup utility
│   ├── dashboard.js               # Dashboard and API documentation HTML
│   ├── db.js                      # SQLite connection, schema and migrations
│   ├── openapi.js                  # OpenAPI specification generation
│   ├── server.js                   # Express API and route definitions
│   ├── seed.js                     # Optional development/demo data seeding
│   └── test-*.js                   # Backend test utilities
├── docs/
│   └── API_DOCUMENTATION.md       # Detailed REST API reference
├── frontend/
│   ├── public/                     # Static images, icons, manifest and service worker
│   └── src/
│       ├── api/client.js            # Frontend API client
│       ├── components/              # Shared interface components
│       ├── pages/                   # Application pages
│       ├── hooks/                   # Reusable React hooks
│       ├── utils/                   # Frontend utilities
│       ├── App.jsx                  # Main application component
│       └── main.jsx                 # Frontend entry point
├── scripts/
│   └── dev.js                      # Starts backend and frontend together
├── Dockerfile                      # Multi-stage container build
├── docker-compose.yml              # Container orchestration configuration
└── package.json                    # Root-level scripts
```

## 🚀 Getting started

### Prerequisites

Install the following before running the project:

- **Node.js 22 or newer** (the project uses the built-in `node:sqlite` module).
- **npm** (included with Node.js).
- **Git** (to clone the repository).

Check your installed versions:

```bash
node --version
npm --version
```

### 1. Clone the repository

```bash
git clone https://github.com/rasesh13/freelance-project-axlero.git
cd freelance-project-axlero
```

### 2. Install dependencies

The backend and frontend maintain separate dependency manifests and lockfiles.

```bash
npm --prefix backend ci
npm --prefix frontend ci
```

### 3. Configure the backend environment

Create a local environment file:

```bash
cp backend/.env.example backend/.env
```

Open `backend/.env` and set a private, sufficiently long random `JWT_SECRET`. Do not commit `.env` files or share production secrets.

Example local configuration:

```env
PORT=5000
NODE_ENV=development
JWT_SECRET=replace-with-a-long-random-secret
CORS_ORIGIN=http://localhost:5173
WORKVERSE_DB_PATH=database.sqlite
```

The backend loads environment variables with `dotenv`. In production, startup fails if `JWT_SECRET` is not configured. In development, a temporary random secret is generated when none is supplied; tokens issued before a backend restart will then no longer validate. Configure a stable secret for persistent local sessions.

### 4. Start the application

From the repository root:

```bash
npm run dev
```

The development orchestrator starts both processes:

| Service | Local address |
|---|---|
| React/Vite frontend | [http://localhost:5173](http://localhost:5173) |
| Express backend | [http://localhost:5000](http://localhost:5000) |
| API health check | [http://localhost:5000/api/health](http://localhost:5000/api/health) |
| Interactive API documentation | [http://localhost:5000/docs](http://localhost:5000/docs) |
| OpenAPI JSON | [http://localhost:5000/openapi.json](http://localhost:5000/openapi.json) |

Open `http://localhost:5173` in your browser. The Vite development server proxies `/api` requests to the backend, so both services need to remain running.

### Run frontend and backend separately

If you prefer separate terminals, run these commands from the repository root.

**Terminal 1 — backend**

```bash
npm run dev:backend
```

**Terminal 2 — frontend**

```bash
npm run dev:frontend
```

### First-time use

A new local database does not automatically contain demo accounts or marketplace listings. Register a client or freelancer account in the application to begin using the marketplace. Optional fixture data can be enabled for development/testing with `WORKVERSE_SEED_DEMO_DATA=true` before the backend starts.

## ⚙️ Environment variables

### Backend

| Variable | Description | Default / behavior |
|---|---|---|
| `PORT` | Port used by the Express server | `5000` |
| `NODE_ENV` | Runtime environment | `development` when not set by the environment |
| `JWT_SECRET` | Secret used to sign and verify JWTs | Random per process in development; required in production |
| `CORS_ORIGIN` | Comma-separated list of allowed frontend origins | `http://localhost:5173,http://127.0.0.1:5173` |
| `WORKVERSE_DB_PATH` | Optional SQLite database file path | `backend/database.sqlite` |
| `WORKVERSE_SEED_DEMO_DATA` | Enables optional demo/fixture data | Disabled unless enabled |

### Frontend

| Variable | Description | Default / behavior |
|---|---|---|
| `VITE_API_BASE_URL` | Full API prefix when frontend and backend are hosted separately | Leave unset to use the local Vite `/api` proxy |

For a separately hosted frontend, set the frontend variable to the API prefix, for example:

```env
VITE_API_BASE_URL=https://api.example.com/api
```

Also add the exact frontend origin to the backend's `CORS_ORIGIN` value. Restart the relevant development/build process after changing environment variables.

## 🧪 Testing and quality checks

Run commands from the repository root.

| Command | Purpose |
|---|---|
| `npm test` | Runs the backend test runner and frontend API-client checks |
| `npm run test:db` | Runs database integrity tests |
| `npm run test:api` | Runs backend API tests |
| `npm run test:client` | Runs frontend API-client checks |
| `npm run test:health` | Checks the running API health endpoint |
| `npm run test:live` | Runs live-data checks (requires the relevant local service/data state) |
| `npm run lint` | Runs frontend ESLint checks |
| `npm run build` | Creates the production frontend build |

The GitHub Actions workflow uses Node.js 22, installs dependencies with `npm ci`, initializes the SQLite database, runs database and backend API tests, and builds the frontend. The CI workflow enables demo fixture data for its test job.

For a complete test report and implementation-specific test notes, see [`backend/TEST_REPORT.md`](backend/TEST_REPORT.md).

## 🗄️ Database backups and seed data

### Create a backup

```bash
npm run backup
```

### List available backups

```bash
npm --prefix backend run backup:list
```

### Seed optional demo data

```bash
npm run db:seed
```

### Re-seed a fresh demo database

```bash
npm run db:seed:fresh
```

> **Caution:** A fresh seed operation is intended for development/demo setup and may replace existing seeded data. Back up any local database you need to keep before running reset-style commands.

## 🐳 Docker

The repository includes a multi-stage `Dockerfile` and a `docker-compose.yml` for containerized execution. The Dockerfile builds the frontend and copies the generated assets into the backend runtime image.

Build the image:

```bash
docker build -t workverse:local .
```

Run the container with an explicitly supplied secret and persistent data directory:

```bash
mkdir -p ./workverse-data

docker run --rm \
  -p 5000:5000 \
  -e NODE_ENV=production \
  -e PORT=5000 \
  -e JWT_SECRET="$(openssl rand -hex 32)" \
  -e CORS_ORIGIN="http://localhost:5173" \
  -e WORKVERSE_DB_PATH=/app/backend/data/database.sqlite \
  -v "$(pwd)/workverse-data:/app/backend/data" \
  workverse:local
```

The API health endpoint is used by the container health check. For production deployment, review the container configuration, persist the SQLite database outside the container, configure the correct frontend origin, and manage secrets through your deployment platform. Do not use a committed or example secret in a production environment.

## 🔌 API and documentation

The backend exposes a REST API under the `/api` prefix. Protected endpoints use bearer-token authentication where required. The detailed reference documents endpoint paths, methods, authentication requirements, request parameters, and response examples.

| Resource | Description |
|---|---|
| Authentication and profile | Registration, login, current user, profile and avatar operations |
| Talent | Talent directory and individual public profiles |
| Projects | Project discovery, creation, updates and deletion |
| Proposals and contracts | Proposal submission/review and contract management |
| Workspace | Kanban tasks, time logs, team members, messages and files |
| Wallet and payments | Wallet records, withdrawal requests and payment-related operations |
| Pricing and billing | Plans, demo subscriptions, checkout configuration and receipts |
| Platform utilities | Search, resources, bookmarks, newsletter, notifications and exports |
| Administration/observability | Health, metrics, statistics and audit-log endpoints |

**Documentation links:**
- [Detailed API documentation](docs/API_DOCUMENTATION.md)
- [Interactive API documentation](http://localhost:5000/docs) (backend must be running)
- [OpenAPI specification](http://localhost:5000/openapi.json) (backend must be running)

### Authentication example

After signing in, use the returned access token in the `Authorization` header for endpoints that require authentication:

```http
Authorization: Bearer <your_access_token>
```

Example health-check request (does not require authentication):

```bash
curl http://localhost:5000/api/health
```

The health endpoint reports the API status and SQLite connectivity. Refer to the API documentation for the exact payloads and authorization requirements of individual routes.

## 🔐 Security and operational notes

- Store secrets in environment variables; never commit real credentials or tokens.
- Use a strong, stable `JWT_SECRET` in any persistent or production environment.
- Restrict `CORS_ORIGIN` to the frontend origins that should be allowed to call the API.
- Passwords are hashed with `bcryptjs`; authentication tokens are signed JWTs.
- The backend applies security-related response headers and an in-memory sliding-window rate limiter to configured routes.
- Protected operations apply authentication and relevant role/ownership checks; do not assume that possession of a resource ID grants access.
- SQLite WAL mode improves concurrent read/write behavior but does not replace backups or operational monitoring.
- The included billing experience is demonstrative and must not be represented as a live payment or escrow service.

## 🧭 Current scope and limitations

| Implemented application behavior | Not provided as a live external service |
|---|---|
| User registration, login and profile management | Production identity provider integration |
| Marketplace listings, proposals and project workspace records | A real-world freelance marketplace network or external job feed |
| Messages and file records managed by the application | Guaranteed external email delivery |
| Pricing selection and simulated billing receipts | Real card processing, escrow custody or freelancer payouts |
| Wallet/payment-related application records | Bank transfers or regulated financial services |

This table describes the current repository's local/demo scope; consult the code and API reference before relying on any workflow in a production context.

## 🤝 Contributing

Contributions and improvements are welcome.

1. Fork the repository and create a focused feature branch.
2. Keep changes scoped and follow the existing project structure and conventions.
3. Install dependencies and configure the local environment.
4. Run the relevant tests, lint checks, and frontend build.
5. Update the API documentation when changing routes, request/response formats, or authorization behavior.
6. Open a pull request with a clear description, verification steps, and any known limitations.

Suggested pre-PR checks:

```bash
npm test
npm run lint
npm run build
```

## 📄 License

The root package declares the project license as **ISC**. Review the repository's distribution and asset requirements before redistributing third-party assets included in the project.

---

<div align="center">
  <strong>Workverse</strong><br>
  Discover talent. Coordinate work. Deliver together.
  <br><br>
  <a href="#workverse">Back to top</a>
</div>
