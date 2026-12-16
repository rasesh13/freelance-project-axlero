# Workverse

### Freelance Marketplace & Project Management Platform

\<p align="center">
&#x20; \<strong>Connecting Talent. Empowering Collaboration. Simplifying Work.\</strong>
\</p>

\<p align="center">
&#x20; A full-stack platform that brings freelance project discovery, collaboration,
&#x20; task management, contracts, and payment workflows together in one workspace.
\</p>

---

## Overview

**Workverse** is a full-stack freelance marketplace and project management platform designed to streamline collaboration between clients and freelancers.

It provides a centralized workspace where clients can discover talent, publish projects, evaluate proposals, manage contracts, and monitor project progress.

Freelancers can explore opportunities, submit proposals, manage assigned projects, track working hours, communicate with clients, and monitor their wallet activities.

By combining marketplace functionality with project management and collaboration tools, Workverse aims to simplify the freelance work lifecycle.

## Key Features

### Authentication & User Management

- User registration and login.
- Role-based access for Clients and Freelancers.
- JWT-based authentication.
- Password hashing using bcryptjs.
- Profile and avatar management.
- Workspace settings.

### Talent Discovery

- Browse freelancer profiles.
- Search and filter talent by category.
- Explore professional skills and availability.
- View freelancer information.

### Project Marketplace

- Browse and search project listings.
- Filter projects by status.
- Create and manage project listings.
- View detailed project information.
- Authorization-based project operations.

### Proposal Management

- Submit proposals for available projects.
- Review proposals as a client.
- Manage proposal statuses.
- Track application progress.

### Contracts & Project Management

- Create and view contracts.
- Update contract information.
- Manage project-related workflows.
- Organize project collaboration.

### Kanban Task Management

- Create and delete tasks.
- Organize tasks into workflow columns.
- Update task statuses.
- Track project progress visually.

### Time Tracking

- Record work sessions.
- Maintain time-tracking history.
- Retrieve previously logged sessions.

### Wallet & Payments

- View wallet information.
- Submit withdrawal requests.
- Retrieve payment records.
- Manage escrow-related workflows.
- Access billing receipts.

### Communication & Collaboration

- Send and retrieve messages.
- Manage workspace team information.
- Maintain file records.
- Access file download routes.

### Notifications

- Retrieve notifications.
- Mark individual notifications as read.
- Mark all notifications as read.
- Delete notifications.

### Additional Platform Features

- Unified search.
- Resource directory.
- Bookmark management.
- Newsletter subscriptions.
- Pricing information.
- Subscription records.
- Workspace and financial exports.
- Audit logs.

---

## Technology Stack

### Frontend

| Technology     | Purpose                              |
| -------------- | ------------------------------------ |
| React 19       | Component-based user interface       |
| Vite           | Development server and build tooling |
| JavaScript     | Application logic                    |
| Tailwind CSS 4 | Responsive styling                   |
| GSAP           | UI animations                        |
| Lucide React   | Icon library                         |
| Three.js       | 3D visual elements                   |

### Backend

| Technology     | Purpose                         |
| -------------- | ------------------------------- |
| Node.js        | JavaScript runtime              |
| Express.js 5   | REST API framework              |
| SQLite         | Relational database             |
| bcryptjs       | Password hashing                |
| JSON Web Token | Authentication                  |
| CORS           | Cross-origin configuration      |
| dotenv         | Environment variable management |

### Development & Quality Assurance

- Git & GitHub
- npm
- ESLint
- Node.js testing utilities
- OpenAPI
- Docker
- GitHub Actions

---

## System Architecture

Workverse follows a client-server architecture in which the React frontend communicates with the Express backend through REST APIs.

```text
                    USER
                      |
                      |
               React Frontend
                  (Vite)
                      |
                      |
                REST API Calls
                      |
                      |
               Express Backend
                      |
              JWT Authentication
                      |
              Authorization Layer
                      |
                      |
                 SQLite DB
                      |
         +------------+------------+
         |            |            |
       Users       Projects      Payments
         |            |            |
      Profiles    Contracts     Wallets
                      |
                Collaboration
                      |
         +------------+------------+
         |            |            |
      Messages      Files     Notifications
```

### Request Lifecycle

1. Users interact with the React frontend.
2. The frontend sends HTTP requests through the API client.
3. Express.js processes incoming requests.
4. Protected routes validate JWT authentication.
5. Role-based and ownership checks are applied where required.
6. Database operations are performed using SQLite.
7. The backend returns JSON responses.
8. The frontend updates the interface based on the response.

### Database & Persistence

Workverse uses SQLite for persistent application data.

The database implementation includes:

- Prepared SQL statements.
- Persistent database storage.
- Write-Ahead Logging (WAL) mode.
- Database initialization and schema management.
- Backup utilities.
- Demo data seeding.

The database location can be configured using `WORKVERSE_DB_PATH`.

---

## Project Structure

```text
freelance-project-axlero/
│
├── backend/
│   ├── backups/
│   ├── .env.example
│   ├── avatar.js
│   ├── backup.js
│   ├── dashboard.js
│   ├── db.js
│   ├── openapi.js
│   ├── seed.js
│   ├── server.js
│   ├── test-api.js
│   ├── test-db.js
│   ├── test-live-data.js
│   ├── test-runner.js
│   ├── TEST_REPORT.md
│   └── package.json
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── api/
│   │   │   └── client.js
│   │   ├── components/
│   │   ├── pages/
│   │   ├── assets/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
│
├── docs/
│   └── API_DOCUMENTATION.md
│
├── scripts/
│   └── dev.js
│
├── .github/
│   └── workflows/
│       └── ci.yml
│
├── Dockerfile
├── docker-compose.yml
├── package.json
└── README.md
```

---

## Getting Started

Follow these instructions to run Workverse locally.

### Prerequisites

Make sure the following tools are installed:

- Node.js compatible with the project dependencies.
- npm.
- Git.
- Visual Studio Code or another code editor.

Verify the installations:

```bash
node --version
npm --version
git --version
```

### 1. Clone the Repository

```bash
git clone https://github.com/rasesh13/freelance-project-axlero.git
```

Navigate into the project:

```bash
cd freelance-project-axlero
```

### 2. Install Dependencies

Install the root dependencies:

```bash
npm install
```

Install backend dependencies:

```bash
cd backend
npm install
```

Install frontend dependencies:

```bash
cd ../frontend
npm install
```

Return to the root directory:

```bash
cd ..
```

### 3. Configure Environment Variables

#### Backend Configuration

Navigate to the backend directory:

```bash
cd backend
```

Create the environment file using the example configuration.

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Configure the required variables:

```env
PORT=5000
NODE_ENV=development
JWT_SECRET=your_long_random_secret
CORS_ORIGIN=http://localhost:5173
WORKVERSE_DB_PATH=database.sqlite
```

| Variable          | Description              | Default            |
| ----------------- | ------------------------ | ------------------ |
| PORT              | Backend server port      | 5000               |
| NODE_ENV          | Application environment  | development        |
| JWT_SECRET        | JWT signing secret       | Configure securely |
| CORS_ORIGIN       | Allowed frontend origin  | localhost:5173     |
| WORKVERSE_DB_PATH | SQLite database location | database.sqlite    |

**Security:** Use a strong, unique JWT secret. Never commit your actual `.env` file.

#### Frontend Configuration

Navigate to the frontend directory:

```bash
cd ../frontend
```

Create the environment file:

```powershell
Copy-Item .env.example .env
```

Configure the API URL according to the variables defined in the frontend environment template.

For local development, the backend address is:

```text
http://localhost:5000
```

### 4. Start the Application

Return to the project root:

```bash
cd ..
```

Start the frontend and backend:

```bash
npm run dev
```

The root development script is configured to start the application services.

### Application Endpoints

| Service               | Local URL                                                                |
| --------------------- | ------------------------------------------------------------------------ |
| Frontend              | [http://localhost:5173](http://localhost:5173)                           |
| Backend               | [http://localhost:5000](http://localhost:5000)                           |
| API Documentation     | [http://localhost:5000/docs](http://localhost:5000/docs)                 |
| OpenAPI Specification | [http://localhost:5000/openapi.json](http://localhost:5000/openapi.json) |
| API Health Check      | [http://localhost:5000/api/health](http://localhost:5000/api/health)     |

### Run Services Separately

Backend:

```bash
npm run dev:backend
```

Frontend:

```bash
npm run dev:frontend
```

### 5. Initialize Demo Data

The backend includes database seeding utilities.

Seed demo data:

```bash
npm run db:seed
```

Create a fresh demo database:

```bash
npm run db:seed:fresh
```

> **Warning:** Fresh database seeding may replace existing demo data. Back up important information before running this operation.

---

## API Documentation

Workverse exposes RESTful APIs through Express.js.

### API Base URL

```text
http://localhost:5000/api
```

### Authentication

Protected endpoints require a valid JWT token.

Include the following header in authenticated requests:

```http
Authorization: Bearer YOUR_JWT_TOKEN
```

### API Modules

| Module         | Main Endpoints                                          |
| -------------- | ------------------------------------------------------- |
| Authentication | `/api/auth/register`, `/api/auth/login`, `/api/auth/me` |
| User Settings  | `/api/settings`                                         |
| Talents        | `/api/talents`                                          |
| Projects       | `/api/projects`                                         |
| Proposals      | `/api/proposals`                                        |
| Contracts      | `/api/contracts`                                        |
| Kanban         | `/api/kanban`                                           |
| Time Tracking  | `/api/time`                                             |
| Wallet         | `/api/wallet`                                           |
| Payments       | `/api/payments`                                         |
| Messages       | `/api/messages`                                         |
| Files          | `/api/files`                                            |
| Team           | `/api/team`                                             |
| Disputes       | `/api/disputes`                                         |
| Billing        | `/api/billing`                                          |
| Notifications  | `/api/notifications`                                    |
| Bookmarks      | `/api/bookmarks`                                        |
| Search         | `/api/search`                                           |
| Resources      | `/api/resources`                                        |
| Audit Logs     | `/api/audit-logs`                                       |

### Documentation Resources

- Detailed API documentation: `docs/API_DOCUMENTATION.md`
- Interactive API documentation: `http://localhost:5000/docs`
- OpenAPI specification: `http://localhost:5000/openapi.json`

### Example: Login Request

```javascript
const response = await fetch(
  "http://localhost:5000/api/auth/login",
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email: "user@example.com",
      password: "password123",
      role: "freelancer"
    })
  }
);

const data = await response.json();

console.log(data);
```

The response contains authentication information, including the JWT token and user details.

### Example: Accessing a Protected Endpoint

```javascript
const response = await fetch(
  "http://localhost:5000/api/auth/me",
  {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    }
  }
);

const data = await response.json();

console.log(data.user);
```

---

## Testing & Quality Assurance

Workverse includes automated backend tests and frontend validation scripts.

### Run the Complete Test Suite

From the project root:

```bash
npm test
```

This runs the configured backend test runner and frontend API client tests.

### Individual Test Commands

| Command               | Description                   |
| --------------------- | ----------------------------- |
| `npm run test:api`    | Backend API integration tests |
| `npm run test:db`     | Database integrity tests      |
| `npm run test:health` | Backend health verification   |
| `npm run test:live`   | Live data and workflow tests  |
| `npm run test:client` | Frontend API client tests     |
| `npm run lint`        | Frontend ESLint validation    |
| `npm run build`       | Frontend production build     |

### Additional Validation

Before submitting changes, run:

```bash
npm test
npm run lint
npm run build
```

The complete test suite previously passed all five backend verification stages:

- Database Integrity & Schema Audit: 17/17 passed.
- REST API Integration Suite: 73/73 passed.
- Productivity API Integration: Passed.
- Live User Ownership & Data Isolation: Passed.
- Isolated Database Backup Verification: Passed.

**Note:** Test results describe the reported verification run. Run the latest checks again after making further code changes.

---

## Database Backup & Management

Workverse includes utilities for database backup and management.

Create a backup:

```bash
npm run backup
```

List available backups:

```bash
npm run backup:list
```

Backups are stored in:

```text
backend/backups/
```

Demo data commands:

```bash
npm run db:seed
npm run db:seed:fresh
```

Always preserve a backup before performing operations that may replace or reset database data.

---

## Docker Support

The repository includes Docker configuration.

Build the Docker image:

```bash
docker build -t workverse .
```

Run the container:

```bash
docker run -p 5000:5000 workverse
```

Start configured services using Docker Compose:

```bash
docker compose up --build
```

Stop the services:

```bash
docker compose down
```

Review the Docker configuration and environment variables before deploying.

---

## Security Considerations

Workverse incorporates several security-related mechanisms.

| Security Area             | Implementation                                    |
| ------------------------- | ------------------------------------------------- |
| Authentication            | JWT-based authentication                          |
| Password Storage          | bcryptjs password hashing                         |
| Authorization             | Role and ownership checks on protected operations |
| Database Queries          | Prepared SQL statements                           |
| Authentication Protection | Rate limiting                                     |
| Cross-Origin Requests     | Configurable CORS                                 |

### Production Recommendations

Before deploying Workverse in a production environment:

- Configure a strong JWT secret.
- Enable HTTPS.
- Restrict CORS to trusted origins.
- Validate incoming request data.
- Review authorization checks across all sensitive endpoints.
- Secure database files and backups.
- Avoid exposing sensitive user information.
- Perform additional testing of financial workflows.
- Configure appropriate logging and monitoring.

---

## Scope & Limitations

The following points describe important implementation boundaries:

1. SQLite is currently used for database persistence rather than a separate database server.
2. Checkout functionality is intended for local demonstration and is not a complete external payment gateway integration.
3. The forgot-password endpoint should not be treated as a complete verified password-reset workflow.
4. File records and download routes do not imply a complete external cloud-storage integration.
5. Financial workflows require additional verification before production use.
6. API authorization requirements vary across endpoints.
7. The OpenAPI specification should remain synchronized with the actual backend routes.

---

## Frontend & Backend Integration

The frontend and backend communicate through HTTP requests and JSON responses.

### Important Integration Files

| File                         | Responsibility                      |
| ---------------------------- | ----------------------------------- |
| `frontend/src/api/client.js` | Frontend API communication          |
| `backend/server.js`          | Backend routes and request handling |
| `backend/openapi.js`         | OpenAPI specification               |

### Integration Flow

```text
React Components
       |
       |
Frontend API Client
       |
       |
HTTP Requests
       |
       |
Express.js Routes
       |
       |
Authentication & Authorization
       |
       |
SQLite Database Operations
       |
       |
JSON Responses
       |
       |
React UI Updates
```

---

## Continuous Integration

Workverse includes a GitHub Actions workflow:

```text
.github/workflows/ci.yml
```

The workflow automates configured project verification tasks.

Refer to the workflow file for the exact jobs, dependency installation steps, and validation commands.

---

## Contributing

Contributions, bug reports, and improvements are welcome.

### Contribution Guidelines

1. Fork the repository.
2. Create a dedicated feature branch.
3. Implement your changes.
4. Run the relevant tests.
5. Commit your changes with a descriptive message.
6. Push your branch.
7. Open a Pull Request.

### Recommended Pre-PR Checks

```bash
npm test
npm run lint
npm run build
```

Keep the API documentation and OpenAPI specification updated whenever endpoint behavior changes.

---

## License

This project is licensed under the **ISC License**, as specified in the root `package.json`.

---

## Project Information

| Attribute      | Details                                    |
| -------------- | ------------------------------------------ |
| Project Name   | Workverse                                  |
| Project Type   | Full-Stack Web Application                 |
| Domain         | Freelance Marketplace & Project Management |
| Frontend       | React 19 + Vite                            |
| Backend        | Node.js + Express.js 5                     |
| Database       | SQLite                                     |
| Authentication | JWT                                        |
| License        | ISC                                        |

---

\<p align="center">   \<strong>WORKVERSE\</strong>   \<br/>   Connecting Talent. Empowering Collaboration. Simplifying Work. \</p>
