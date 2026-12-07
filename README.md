<div align="center">

  <img src="frontend/public/favicon.svg" alt="Workverse Logo" width="90" />

  # Workverse

  ### Find the Right People. Build the Right Work.

  A local-first freelance marketplace and project collaboration platform designed to connect clients with independent professionals.

  <br />

  ![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)
  ![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
  ![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
  ![Express](https://img.shields.io/badge/Express-5-black?logo=express)
  ![SQLite](https://img.shields.io/badge/Database-SQLite-003B57?logo=sqlite&logoColor=white)
  ![License](https://img.shields.io/badge/License-ISC-blue.svg)

  <a href="https://github.com/rasesh13/freelance-project-axlero/actions/workflows/ci.yml">
    <img src="https://github.com/rasesh13/freelance-project-axlero/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
  </a>

  <br /><br />

  **[Overview](#-overview) · [Features](#-key-features) · [Architecture](#-system-architecture) · [Installation](#-getting-started) · [API Documentation](#-api-documentation)**

</div>

---

![Workverse Architecture](frontend/public/images/hero-architecture-final.jpg)

> **Project Scope:** Workverse is a local-first demonstration application. Marketplace, workspace, and finance-related records are persisted in SQLite. Billing, checkout, and escrow-related experiences are simulated and do not process real payments, hold actual funds, or execute payouts.

# 📌 Overview

Workverse is a freelance marketplace and project management workspace that brings clients and independent professionals together through a unified platform.

Instead of managing freelancers, projects, proposals, contracts, and communication across multiple tools, Workverse provides a centralized environment for the entire project collaboration lifecycle.

The platform supports two primary user roles:

- **Clients:** Publish projects, discover professionals, evaluate proposals, manage contracts, and coordinate project delivery.
- **Freelancers:** Create professional profiles, explore opportunities, submit proposals, manage awarded projects, and collaborate with clients.

Built with React, Node.js, Express, and SQLite, Workverse combines a responsive frontend with a structured REST API, JWT authentication, and persistent database storage.

## ✨ Key Features

### 1. Talent Discovery & Professional Profiles

- Browse and discover freelancer profiles.
- Search and filter professionals by skills and other profile information.
- View individual freelancer profile pages.
- Manage professional titles, skills, availability, and account details.
- Upload profile photographs or use generated avatar artwork.
- Support for JPEG, PNG, and WebP images with backend validation.

### 2. Freelance Project Marketplace

- Publish and explore freelance opportunities.
- View detailed project information and status.
- Bookmark relevant project listings.
- Submit and manage project proposals.
- Review proposal statuses.
- Role-based project operations.
- Account ownership and authorization checks.

### 3. Contracts & Project Management

- View and manage project contracts.
- Organize work through Kanban task boards.
- Track project progress and time entries.
- Manage project team members.
- Exchange project-related messages.
- Access project files and workspace information.
- Maintain milestone and dispute-related records.

### 4. Dashboard & Collaboration

- Dedicated client and freelancer experiences.
- Project activity and progress tracking.
- Centralized workspace information.
- Notification and user settings management.
- Platform-wide search functionality.
- Keyboard navigation using `Ctrl + K` / `Cmd + K`.

### 5. Wallet & Billing Experience

- Wallet and finance-related records.
- Demo payment states and wallet ledger records.
- Pricing plans and subscription interfaces.
- Simulated checkout and receipt generation.
- Supported financial data exports.

**Important:** These are demonstration workflows. No real payment gateway, escrow custody, bank transfer, or freelancer payout is integrated.

### 6. Security & Platform Utilities

- JWT-based authentication.
- Password hashing with bcryptjs.
- Client and freelancer role separation.
- Protected API endpoints.
- Resource ownership validation.
- Security headers and configured rate limiting.
- Audit-log and health-related endpoints.
- Responsive interface and Progressive Web App assets.

---

# 🧰 Technology Stack

| Layer | Technologies | Purpose |
|---|---|---|
| Frontend | React 19, JavaScript | Component-based user interface |
| Build Tool | Vite 8 | Development server and production builds |
| Styling | Tailwind CSS 4 | Responsive UI and styling |
| Icons | Lucide React | Consistent interface icons |
| Animation | GSAP | Interactive animations |
| Graphics | Three.js | Visual elements |
| Backend | Node.js 22+, Express 5 | REST API and server-side logic |
| Authentication | JWT, bcryptjs | Authentication and password security |
| Database | SQLite, WAL | Persistent application storage |
| API Documentation | OpenAPI 3.0 | API specification and documentation |
| Utilities | CORS, dotenv | Configuration and cross-origin handling |
| Testing | Node.js Test Scripts, ESLint | Backend and frontend quality checks |
| CI/CD | GitHub Actions | Automated verification workflow |

---

# 🏗️ System Architecture

Workverse follows a client-server architecture in which the React frontend communicates with the Express backend through REST API endpoints.

```mermaid
flowchart TD
    A[Client / Freelancer] --> B[React 19 Frontend]
    B -->|HTTP Requests /api| C[Express 5 Backend]

    C --> D[Middleware Layer]
    D --> E[JWT Authentication]
    E --> F[Role & Ownership Validation]

    F --> G[Application Routes]
    G --> H[(SQLite Database)]

    G --> I[Profile & Avatar Utilities]
    G --> J[Marketplace Services]
    G --> K[Project Workspace]

    C --> L[OpenAPI Documentation]
```

### Request Lifecycle

1. The user interacts with the React application.
2. The frontend API client sends HTTP requests to the Express backend.
3. Express processes requests through configured middleware.
4. Protected routes validate authentication tokens.
5. Authorization and ownership checks are applied.
6. Application logic reads or updates SQLite records.
7. The backend returns JSON responses to the frontend.

### Database & Persistence

- SQLite provides persistent application storage.
- Database initialization and schema management are handled through `backend/db.js`.
- Write-Ahead Logging (WAL) mode is enabled.
- Foreign-key enforcement maintains relational integrity.
- The default database location is `backend/database.sqlite`.
- `WORKVERSE_DB_PATH` allows configuring an alternative database location.

---

# 📁 Project Structure

```text
freelance-project-axlero/
│
├── .github/
│   └── workflows/
│       └── ci.yml
│
├── backend/
│   ├── .env.example
│   ├── avatar.js
│   ├── backup.js
│   ├── dashboard.js
│   ├── db.js
│   ├── openapi.js
│   ├── server.js
│   ├── seed.js
│   └── test-*.js
│
├── docs/
│   └── API_DOCUMENTATION.md
│
├── frontend/
│   ├── public/
│   └── src/
│       ├── api/
│       ├── components/
│       ├── hooks/
│       ├── pages/
│       ├── utils/
│       ├── App.jsx
│       └── main.jsx
│
├── scripts/
│   └── dev.js
│
├── Dockerfile
├── docker-compose.yml
├── package.json
└── README.md
```

---

# 🚀 Getting Started

Follow these steps to run Workverse locally.

## Prerequisites

Make sure the following tools are installed:

- Node.js 22 or newer
- npm
- Git

Verify your installations:

```bash
node --version
npm --version
git --version
```

## 1. Clone the Repository

```bash
git clone https://github.com/rasesh13/freelance-project-axlero.git

cd freelance-project-axlero
```

## 2. Install Dependencies

Install frontend and backend dependencies:

```bash
npm --prefix backend ci

npm --prefix frontend ci
```

## 3. Configure Environment Variables

Create the backend environment file:

```bash
cp backend/.env.example backend/.env
```

Open `backend/.env` and configure:

```env
PORT=5000
NODE_ENV=development
JWT_SECRET=your-long-random-secret
CORS_ORIGIN=http://localhost:5173
WORKVERSE_DB_PATH=database.sqlite
```

### Environment Configuration

| Variable | Description | Default |
|---|---|---|
| `PORT` | Backend server port | `5000` |
| `NODE_ENV` | Runtime environment | `development` |
| `JWT_SECRET` | JWT signing secret | Random per process in development |
| `CORS_ORIGIN` | Allowed frontend origins | Local Vite origins |
| `WORKVERSE_DB_PATH` | SQLite database location | `backend/database.sqlite` |
| `WORKVERSE_SEED_DEMO_DATA` | Enables optional demo data | Disabled |

**Security Note:** Always configure a stable, sufficiently strong `JWT_SECRET` for persistent or production environments. Never commit real credentials or environment files.

## 4. Run the Application

Start the frontend and backend together from the repository root:

```bash
npm run dev
```

### Application URLs

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend | http://localhost:5000 |
| API Health | http://localhost:5000/api/health |
| Interactive API Docs | http://localhost:5000/docs |
| OpenAPI Specification | http://localhost:5000/openapi.json |

Open your browser and visit:

**http://localhost:5173**

### Run Services Separately

If you prefer separate terminals:

**Terminal 1 — Backend**

```bash
npm run dev:backend
```

**Terminal 2 — Frontend**

```bash
npm run dev:frontend
```

## 5. First-Time Setup

A newly initialized database does not automatically contain demo users or marketplace listings.

You can:

- Register a new client account.
- Register a freelancer account.
- Complete your professional profile.
- Start publishing or exploring projects.

Optional demo data can be enabled by setting this environment variable before starting the backend:

```env
WORKVERSE_SEED_DEMO_DATA=true
```

---

# 🧪 Testing & Quality Assurance

Workverse includes automated checks for backend functionality, database integrity, API behavior, and frontend quality.

Run the following commands from the project root:

| Command | Description |
|---|---|
| `npm test` | Runs the configured test suite |
| `npm run test:db` | Database integrity checks |
| `npm run test:api` | Backend API tests |
| `npm run test:client` | Frontend API-client tests |
| `npm run test:health` | API health verification |
| `npm run test:live` | Live-data validation |
| `npm run lint` | Frontend ESLint checks |
| `npm run build` | Production frontend build |

### Continuous Integration

GitHub Actions provides automated repository verification.

The CI workflow is configured to:

1. Set up Node.js 22.
2. Install project dependencies.
3. Initialize the SQLite database.
4. Execute database and backend API checks.
5. Build the frontend application.

Check the workflow status:

[GitHub Actions – Workverse CI](https://github.com/rasesh13/freelance-project-axlero/actions/workflows/ci.yml)



### Available Root-Level Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the local development setup |
| `npm run dev:backend` | Starts the Express backend |
| `npm run dev:frontend` | Starts the Vite frontend |
| `npm start` | Starts the backend |
| `npm run build` | Builds the frontend for production |
| `npm test` | Runs the backend test suite and frontend API-client tests |
| `npm run test:api` | Runs API tests |
| `npm run test:db` | Runs database tests |
| `npm run test:health` | Checks the local health endpoint |
| `npm run test:live` | Runs live-data tests |
| `npm run test:client` | Runs frontend API-client tests |
| `npm run lint` | Runs frontend ESLint |
| `npm run backup` | Creates a database backup |
| `npm run db:seed` | Runs the database seed utility |
| `npm run db:seed:fresh` | Runs the fresh seed workflow against the selected database |

Run commands from the repository root unless the command explicitly says otherwise. The `test:health` command expects the backend to be running on the configured local port.

For detailed test information, refer to:

`backend/TEST_REPORT.md`

---

# 🗄️ Database Backup & Management

Workverse includes database backup and demo-data utilities.

### Create a Database Backup

```bash
npm run backup
```

### List Available Backups

```bash
npm --prefix backend run backup:list
```

### Seed Demo Data

Set `WORKVERSE_SEED_DEMO_DATA=true` in the shell running the command. The standalone seed script does not load `backend/.env` itself. Use a separate database for fixtures. For example, in PowerShell:

```powershell
$env:WORKVERSE_DB_PATH = Join-Path $env:TEMP 'workverse-demo.sqlite'
$env:WORKVERSE_SEED_DEMO_DATA = 'true'
npm run db:seed
```

### Reset Transient Records in a Demo Database

```powershell
$env:WORKVERSE_DB_PATH = Join-Path $env:TEMP 'workverse-demo.sqlite'
$env:WORKVERSE_SEED_DEMO_DATA = 'true'
npm run db:seed:fresh
```

> **Warning:** `db:seed:fresh` deletes existing messages, files, time logs, wallet transactions, bookmarks, and notifications in the selected database before reseeding. It does not create a new database. The command refuses the default database path; use a disposable demo database selected with `WORKVERSE_DB_PATH`.

---

# 🐳 Docker Support

Workverse includes Docker configuration for containerized execution.

### Build Docker Image

```bash
docker build -t workverse:local .
```

### Run Docker Container

```bash
docker run --rm \
  -p 5000:5000 \
  -e NODE_ENV=production \
  -e PORT=5000 \
  -e JWT_SECRET="your-secure-secret" \
  -e CORS_ORIGIN="http://localhost:5173" \
  -e WORKVERSE_DB_PATH=/app/backend/data/database.sqlite \
  -v workverse-data:/app/backend/data \
  workverse:local
```

For production deployment, configure persistent storage, secure environment variables, and the appropriate frontend origin.

---

# 🔌 API Documentation

Workverse provides a RESTful API under the `/api` prefix.

The API supports authentication, marketplace operations, project management, collaboration, and platform utilities.

### API Modules

| Module | Functionality |
|---|---|
| Authentication | Registration, login, and user authentication |
| Profiles | Account information and avatar management |
| Talent | Freelancer directory and professional profiles |
| Projects | Project creation, discovery, and management |
| Proposals | Proposal submission and review |
| Contracts | Contract management |
| Workspace | Tasks, time logs, teams, messages, and files |
| Wallet | Wallet and finance-related records |
| Billing | Pricing plans and simulated checkout |
| Notifications | User notifications and settings |
| Administration | Health, metrics, statistics, and audit logs |

### Documentation Resources

- [Detailed API Documentation](docs/API_DOCUMENTATION.md)
- Interactive API Documentation: `http://localhost:5000/docs`
- OpenAPI Specification: `http://localhost:5000/openapi.json`

The interactive documentation requires the backend server to be running.


### Core API Endpoint Reference

The following table summarizes the main API routes registered by the backend. All routes are served by the Express application; most application routes are under `/api`.

| Area | Method | Endpoint | Access |
|---|---|---|---|
| Health | `GET` | `/api/health` | Public |
| Authentication | `POST` | `/api/auth/register` | Public |
| Authentication | `POST` | `/api/auth/login` | Public / rate-limited |
| Authentication | `GET` | `/api/auth/me` | JWT required |
| Profile | `PATCH` | `/api/auth/profile` | JWT required |
| Avatar | `PUT` | `/api/auth/avatar` | JWT required |
| Talent | `GET` | `/api/talents` | Public |
| Talent | `GET` | `/api/talents/:id` | Public |
| Projects | `GET` | `/api/projects` | Public |
| Projects | `GET` | `/api/projects/:id` | Public |
| Projects | `POST` | `/api/projects` | Client role |
| Projects | `PATCH` | `/api/projects/:id` | Client role / ownership checks |
| Proposals | `GET` | `/api/proposals` | JWT required |
| Proposals | `POST` | `/api/proposals` | Freelancer role |
| Proposals | `PATCH` | `/api/proposals/:id/status` | JWT required / authorization checks |
| Contracts | `GET` | `/api/contracts` | JWT required |
| Contracts | `POST` | `/api/contracts` | Client role |
| Contracts | `GET` | `/api/contracts/:id` | JWT required / participant checks |
| Contracts | `PATCH` | `/api/contracts/:id` | JWT required / participant checks |
| Kanban | `GET` | `/api/kanban` | JWT required |
| Kanban | `POST` | `/api/kanban` | JWT required |
| Time tracking | `GET` | `/api/time/logs` | JWT required |
| Time tracking | `POST` | `/api/time/log` | JWT required |
| Messages | `GET` | `/api/messages` | JWT required |
| Messages | `POST` | `/api/messages` | JWT required |
| Team | `GET` | `/api/team` | JWT required |
| Files | `GET` | `/api/files` | JWT required |
| Files | `POST` | `/api/files` | JWT required |
| Files | `GET` | `/api/files/:id/download` | JWT required / access checks |
| Wallet | `GET` | `/api/wallet` | JWT required |
| Payments | `GET` | `/api/payments` | JWT required |
| Notifications | `GET` | `/api/notifications` | JWT required |
| Search | `GET` | `/api/search` | Public / optional authentication |
| Bookmarks | `GET` | `/api/bookmarks` | JWT required |
| Workspace export | `GET` | `/api/workspace/export` | JWT required |

> This is a quick reference, not a replacement for the detailed API contract. Some routes apply additional ownership, participant, or role checks inside their handlers. Check `docs/API_DOCUMENTATION.md` and the live OpenAPI schema for the complete route list, accepted fields, and response shapes.

### Example: Calling a Protected Endpoint

After a successful login, include the returned access token in the `Authorization` header.

```bash
curl http://localhost:5000/api/auth/me \
  -H "Accept: application/json" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### Example: Login Request

```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "your-password"
  }'
```

Use the exact login fields and response format exposed by the running API/OpenAPI specification if they differ from this illustrative example. Never use real credentials in documentation, screenshots, or source control.

### API Error Handling

Frontend integrations should check the HTTP status code before treating a response as successful.

| Status | Meaning | Suggested frontend behavior |
|---|---|---|
| `200 OK` | Request completed successfully | Render or refresh returned data |
| `201 Created` | A resource was created | Show confirmation and update the relevant view |
| `204 No Content` | Request succeeded without a response body | Do not attempt to parse JSON |
| `400 Bad Request` | Invalid or incomplete request | Display field or validation feedback |
| `401 Unauthorized` | Missing or invalid authentication | Ask the user to sign in again |
| `403 Forbidden` | Authenticated user lacks permission | Show an access-denied message |
| `404 Not Found` | Resource or route was not found | Show a not-found state |
| `429 Too Many Requests` | Rate limit reached | Ask the user to wait before retrying |
| `500 Internal Server Error` | Unexpected server failure | Show a generic error and retain diagnostic details only in development |

The exact status and error-body shape depend on the route handler. Use the live API response and OpenAPI specification as the source of truth.


### Authentication

Protected endpoints use JWT bearer-token authentication.

Example:

```http
Authorization: Bearer <your_access_token>
```

Public health-check endpoint:

```bash
curl http://localhost:5000/api/health
```

---



---

# 🔄 Frontend & Backend Integration

The frontend is a Vite-powered React application and the backend is an Express REST API.

- Frontend development server: `http://localhost:5173`
- Backend development server: `http://localhost:5000`
- API base path: `/api`
- API documentation: `/docs`
- OpenAPI JSON: `/openapi.json`

The frontend should use the backend API rather than directly reading or modifying the SQLite database. Protected requests should attach the JWT bearer token. The backend remains responsible for validating input, checking roles, and enforcing resource ownership.

When adding or changing an endpoint:

1. Implement the route and validation in the backend.
2. Update the OpenAPI definition.
3. Add or update the corresponding API tests.
4. Update `docs/API_DOCUMENTATION.md`.
5. Update frontend API helpers and UI states.
6. Verify the feature with both authorized and unauthorized test cases.

# 🔐 Security Considerations

Security is an important part of the Workverse backend architecture.

Implemented security-related mechanisms include:

- Password hashing using bcryptjs.
- JWT-based authentication.
- Client and freelancer role separation.
- Protected API routes.
- Resource-level ownership validation.
- Configured CORS policies.
- Security-related HTTP response headers.
- In-memory request rate limiting on configured routes.
- Environment-based secret management.

SQLite WAL mode supports concurrent database access but does not replace backups or production monitoring.

---

# ⚠️ Scope & Limitations

Workverse is designed as a local-first demonstration platform.

| Available Functionality | Current Limitation |
|---|---|
| User registration and authentication | No external identity provider |
| Freelancer marketplace | No external job-feed integration |
| Project collaboration | No guaranteed external email delivery |
| Wallet and payment records | No real bank transfers |
| Checkout and receipts | No live payment gateway |
| Escrow-related records | No actual escrow custody or payouts |

The application demonstrates marketplace and collaboration workflows without claiming to provide regulated financial services.

---

# 🤝 Contributing

Contributions and improvements are welcome.

To contribute:

1. Fork the repository.
2. Create a dedicated feature branch.
3. Make focused changes following the existing project structure.
4. Install dependencies and configure the environment.
5. Run relevant tests and quality checks.
6. Update documentation when changing API behavior.
7. Submit a pull request with a clear description and verification details.

### Recommended Pre-PR Checks

```bash
npm test

npm run lint

npm run build
```

---

# 📄 License

This project is distributed under the **ISC License**, as declared in the root package configuration.

Review third-party asset requirements before redistributing bundled assets.

---

<div align="center">

  <img src="frontend/public/favicon.svg" alt="Workverse" width="52" />

  ## Workverse

  **Discover Talent. Coordinate Work. Deliver Together.**

  Built to simplify freelance collaboration.

  <br />

  [Back to Top ↑](#workverse)

</div>
