
# ❄️ WORKVERSE
### Freelance Marketplace & Project Management Platform

<p align="center">
  A unified platform connecting freelancers and clients through project discovery, collaboration, contracts, task management, and payment workflows.
</p>

---

## 📌 Overview

**Workverse** is a full-stack freelance marketplace and project management platform designed to simplify the way clients and freelancers collaborate.

The platform provides an integrated environment where clients can discover talent, publish projects, manage contracts, review proposals, and monitor project progress.

Freelancers can explore opportunities, submit proposals, manage assigned work, track working hours, communicate with clients, and monitor their wallet.

Workverse combines marketplace functionality with project management and collaboration tools in a single application.

---

## ✨ Key Features

### 1. Authentication & User Management
- User registration and login.
- Separate Client and Freelancer roles.
- JWT-based authentication.
- Secure password hashing using bcryptjs.
- Profile management.
- Avatar management.
- Workspace settings.

### 2. Talent Discovery
- Browse registered freelancers.
- View freelancer profiles.
- Search talents.
- Filter talents by category.
- View professional details, skills, and availability.

### 3. Freelance Project Marketplace
- Browse available projects.
- Search projects.
- Filter projects by status.
- Create new project listings as a client.
- View project details.
- Update and delete projects subject to authorization.

### 4. Proposal Management
- Freelancers can submit project proposals.
- Clients can review proposals.
- Proposal status management.
- Track application progress.

### 5. Contracts & Project Management
- Create contracts.
- View contract information.
- Update contract details.
- Manage project-related workflows.

### 6. Kanban Task Management
- Create Kanban tasks.
- Organize tasks into workflow columns.
- Update task columns.
- Delete tasks.
- Manage project progress.

### 7. Time Tracking
- Log work sessions.
- Maintain time-tracking records.
- Retrieve previously recorded work sessions.

### 8. Wallet & Payment Management
- View wallet information.
- Submit withdrawal requests.
- Retrieve payment records.
- Manage escrow-related payment release workflows.
- Access billing receipts.

### 9. Communication & Collaboration
- Retrieve messages.
- Send messages.
- Manage workspace team information.
- Maintain file records.
- Access file downloads.

### 10. Notifications
- Retrieve notifications.
- Mark individual notifications as read.
- Mark all notifications as read.
- Delete notifications.

### 11. Platform Utilities
- Unified search.
- Resources directory.
- Bookmark management.
- Newsletter subscription.
- Pricing information.
- Subscription records.
- Workspace exports.
- Financial exports.
- Audit logs.

---

## 🧰 Technology Stack

### Frontend

| Technology | Purpose |
|---|---|
| React 19 | User interface |
| Vite | Development server and build tool |
| JavaScript | Application logic |
| Tailwind CSS 4 | Styling |
| GSAP | Animations |
| Lucide React | Icons |
| Three.js | 3D visual elements |

### Backend

| Technology | Purpose |
|---|---|
| Node.js | JavaScript runtime |
| Express.js 5 | REST API framework |
| SQLite | Database |
| bcryptjs | Password hashing |
| jsonwebtoken | JWT authentication |
| CORS | Cross-origin resource sharing |
| dotenv | Environment configuration |

### Development & Testing

- ESLint
- Node.js built-in testing utilities
- npm
- Docker
- Git and GitHub
- OpenAPI

---

## 🏗️ System Architecture

Workverse follows a client-server architecture.

```text
                 USER
                  |
                  |
          React Frontend
             (Vite)
                  |
                  |
             REST APIs
                  |
                  |
          Express.js Backend
                  |
          JWT Authentication
                  |
                  |
             SQLite DB
                  |
       +----------+----------+
       |          |          |
      Users    Projects    Payments
       |          |          |
    Profiles  Contracts   Wallets
                  |
             Collaboration
                  |
       +----------+----------+
       |          |          |
     Messages   Files    Notifications
```

### Request Lifecycle

1. The user interacts with the React frontend.
2. The frontend sends an HTTP request to the backend.
3. Express.js receives the request.
4. Protected endpoints validate the JWT token.
5. Role and authorization checks are performed where required.
6. The backend executes database operations using SQLite.
7. The backend returns a JSON response.
8. The frontend updates the interface using the response data.

### Database & Persistence

Workverse uses SQLite for persistent application data.

The database implementation includes:
- Prepared SQL statements.
- Persistent database storage.
- Write-Ahead Logging (WAL) mode.
- Database initialization and schema management.
- Backup utilities.
- Demo data seeding.

The database location is configurable through `WORKVERSE_DB_PATH`.

---

## 📁 Project Structure

```text
freelance-project-axlero-main/
│
├── backend/
│   ├── backups/
│   │   └── .gitkeep
│   │
│   ├── .env.example
│   ├── .gitignore
│   │
│   ├── avatar.js
│   ├── backup.js
│   ├── dashboard.js
│   ├── db.js
│   ├── openapi.js
│   ├── seed.js
│   ├── server.js
│   │
│   ├── test-api.js
│   ├── test-db.js
│   ├── test-live-data.js
│   ├── test-runner.js
│   ├── TEST_REPORT.md
│   │
│   └── package.json
│
├── frontend/
│   ├── public/
│   │   ├── images/
│   │   ├── ref/
│   │   ├── icons.svg
│   │   ├── favicon.svg
│   │   ├── manifest.json
│   │   └── sw.js
│   │
│   ├── src/
│   │   ├── api/
│   │   │   └── client.js
│   │   │
│   │   ├── components/
│   │   ├── pages/
│   │   ├── assets/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   └── main.jsx
│   │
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

# 🚀 Getting Started

Follow the instructions below to set up Workverse locally.

## Prerequisites

Make sure the following tools are installed:

- Node.js (compatible with the installed Vite and backend dependencies).
- npm.
- Git.
- A code editor such as Visual Studio Code.

Check the installed versions:

```bash
node --version
npm --version
```

---

## 1. Clone the Repository

```bash
git clone YOUR_REPOSITORY_URL
```

Navigate into the project:

```bash
cd freelance-project-axlero-main
```

---

## 2. Install Dependencies

Install root-level dependencies and project dependencies.

### Root Dependencies

```bash
npm install
```

### Backend Dependencies

```bash
cd backend
npm install
```

### Frontend Dependencies

```bash
cd ../frontend
npm install
```

Return to the root directory:

```bash
cd ..
```

---

## 3. Configure Environment Variables

### Backend Configuration

Navigate to the backend directory:

```bash
cd backend
```

Create a `.env` file:

```bash
cp .env.example .env
```

Configure the following variables:

```env
PORT=5000
NODE_ENV=development
JWT_SECRET=your_long_random_secret
CORS_ORIGIN=http://localhost:5173
WORKVERSE_DB_PATH=database.sqlite
```

### Environment Variables

| Variable | Description | Default |
|---|---|---|
| PORT | Backend server port | 5000 |
| NODE_ENV | Runtime environment | development |
| JWT_SECRET | JWT signing secret | Must be configured |
| CORS_ORIGIN | Allowed frontend origin | localhost:5173 |
| WORKVERSE_DB_PATH | Database file path | database.sqlite |

**Security:** Use a strong random JWT secret and never commit your real `.env` file.

### Frontend Configuration

Navigate to the frontend directory:

```bash
cd ../frontend
```

Create the environment file:

```bash
cp .env.example .env
```

Use the API URL specified by the frontend environment template.

For local development, the backend address is:

```text
http://localhost:5000
```

---

## 4. Run the Application

Return to the root directory:

```bash
cd ..
```

Start both frontend and backend services:

```bash
npm run dev
```

The development script starts the application services.

### Application URLs

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend | http://localhost:5000 |
| API Documentation | http://localhost:5000/docs |
| OpenAPI Specification | http://localhost:5000/openapi.json |
| API Health | http://localhost:5000/api/health |

### Run Services Separately

**Backend:**

```bash
npm run dev:backend
```

**Frontend:**

```bash
npm run dev:frontend
```

---

## 5. First-Time Setup

The backend includes database seeding utilities.

To seed demo data:

```bash
npm run db:seed
```

To seed a fresh demo database:

```bash
npm run db:seed:fresh
```

**Warning:** The fresh seeding operation is intended for demo setup. Do not run it against a database containing data you need to preserve.

---

# 🔌 API Documentation

Workverse provides a RESTful API using Express.js.

The API is organized into separate functional modules.

### API Base URL

```text
http://localhost:5000/api
```

### Authentication

Protected endpoints require a JWT token.

Include the following HTTP header:

```http
Authorization: Bearer YOUR_JWT_TOKEN
```

### API Modules

| Module | Main Endpoints |
|---|---|
| Authentication | `/api/auth/register`, `/api/auth/login`, `/api/auth/me` |
| User Settings | `/api/settings` |
| Talents | `/api/talents` |
| Projects | `/api/projects` |
| Proposals | `/api/proposals` |
| Contracts | `/api/contracts` |
| Kanban | `/api/kanban` |
| Time Tracking | `/api/time` |
| Wallet | `/api/wallet` |
| Payments | `/api/payments` |
| Messages | `/api/messages` |
| Files | `/api/files` |
| Team | `/api/team` |
| Disputes | `/api/disputes` |
| Billing | `/api/billing` |
| Notifications | `/api/notifications` |
| Bookmarks | `/api/bookmarks` |
| Search | `/api/search` |
| Resources | `/api/resources` |
| Audit Logs | `/api/audit-logs` |

### Documentation Resources

The detailed API documentation is available at:

```text
docs/API_DOCUMENTATION.md
```

The interactive documentation interface is available at:

```text
http://localhost:5000/docs
```

The OpenAPI JSON specification is available at:

```text
http://localhost:5000/openapi.json
```

---

## Example: Login Request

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

The response contains a JWT token and user information.

## Example: Calling a Protected Endpoint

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

# 🧪 Testing & Quality Assurance

Workverse includes backend testing utilities and frontend validation scripts.

### Run All Tests

From the root directory:

```bash
npm test
```

This runs the backend test runner followed by frontend API client tests.

### Backend API Tests

```bash
npm run test:api
```

### Database Tests

```bash
npm run test:db
```

### Health Check

Start the backend first, then run:

```bash
npm run test:health
```

### Live Data Tests

```bash
npm run test:live
```

### Frontend API Client Tests

```bash
npm run test:client
```

### Frontend Linting

```bash
npm run lint
```

### Production Build

```bash
npm run build
```

### Available Root-Level Commands

| Command | Description |
|---|---|
| `npm run dev` | Start frontend and backend |
| `npm run dev:backend` | Start backend |
| `npm run dev:frontend` | Start frontend |
| `npm start` | Start backend |
| `npm run build` | Build frontend |
| `npm test` | Run main test suite |
| `npm run test:api` | Run API tests |
| `npm run test:db` | Run database tests |
| `npm run test:health` | Check backend health |
| `npm run test:live` | Run live data tests |
| `npm run test:client` | Run frontend API client tests |
| `npm run lint` | Run frontend ESLint |
| `npm run backup` | Create database backup |
| `npm run backup:list` | List available backups |
| `npm run db:seed` | Seed demo data |
| `npm run db:seed:fresh` | Fresh demo database seeding |

---

# 🗄️ Database Backup & Management

Workverse includes a database backup utility.

### Create a Database Backup

```bash
npm run backup
```

### List Available Backups

```bash
npm run backup:list
```

Backups are maintained inside:

```text
backend/backups/
```

### Seed Demo Data

```bash
npm run db:seed
```

### Reset Demo Database

```bash
npm run db:seed:fresh
```

**Note:** Always back up important database information before running operations that reset or replace demo data.

---

# 🐳 Docker Support

The repository includes Docker configuration files.

### Build Docker Image

```bash
docker build -t workverse .
```

### Run Docker Container

```bash
docker run -p 5000:5000 workverse
```

### Docker Compose

To start the configured services:

```bash
docker compose up --build
```

To stop the services:

```bash
docker compose down
```

Review the Docker configuration and environment variables before deploying to production.

---

# 🔐 Security Considerations

Workverse implements several security-related mechanisms.

### 1. JWT Authentication

JWT tokens are used to authenticate users accessing protected API endpoints.

### 2. Password Hashing

Passwords are hashed using bcryptjs before being stored in the database.

### 3. Role-Based Authorization

Selected operations are restricted based on user roles.

Supported roles include:

- Client
- Freelancer

### 4. Database Security

The backend uses prepared SQL statements to reduce SQL injection risks.

### 5. Rate Limiting

Authentication endpoints include rate-limiting controls.

### 6. CORS

Cross-origin requests are configured using environment variables.

### Production Recommendations

- Use a strong JWT secret.
- Enable HTTPS.
- Configure production CORS restrictions.
- Validate all request data.
- Apply authorization checks consistently.
- Protect database backups.
- Avoid exposing sensitive user information.
- Do not store production credentials in source code.
- Verify financial workflows before processing real payments.

---

# ⚠️ Scope & Limitations

The following implementation details should be considered when deploying or extending the application:

1. The database currently uses SQLite rather than a separate database server.
2. The checkout implementation is a local demo, not a complete external payment gateway.
3. The forgot-password endpoint should not be considered a complete verified password-reset workflow.
4. File records and download routes should not be confused with a full external cloud-storage integration.
5. Some financial operations require additional testing before production use.
6. API access and authorization requirements vary by endpoint.
7. The OpenAPI specification and actual backend route implementation should be kept synchronized.

---

# 🔄 Frontend & Backend Integration

The React frontend communicates with the Express backend using HTTP requests.

The frontend API client is maintained in:

```text
frontend/src/api/client.js
```

The backend API implementation is maintained in:

```text
backend/server.js
```

The OpenAPI specification is maintained in:

```text
backend/openapi.js
```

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
Authentication Middleware
       |
       |
Database Operations
       |
       |
JSON Response
       |
       |
React UI Updates
```

---

# 🔄 Continuous Integration

The repository includes a GitHub Actions workflow:

```text
.github/workflows/ci.yml
```

The workflow provides automated checks for the project.

Review the workflow configuration for the exact jobs, dependency installation steps, and validation commands executed during CI.

---

# 🤝 Contributing

Contributions and improvements are welcome.

### Contribution Workflow

1. Fork the repository.
2. Create a feature branch.
3. Implement the changes.
4. Test the implementation.
5. Commit the changes.
6. Push the branch.
7. Submit a pull request.

### Recommended Pre-PR Checks

```bash
npm test
npm run lint
npm run build
```

Keep API documentation synchronized whenever backend endpoints or request/response formats change.

---

# 📄 License

This project is licensed under the ISC License, as specified in the root project package configuration.

---

# 👨‍💻 Project Information

**Project Name:** Workverse  
**Project Type:** Full-Stack Web Application  
**Domain:** Freelance Marketplace & Project Management  
**Frontend:** React + Vite  
**Backend:** Node.js + Express.js  
**Database:** SQLite  
**Authentication:** JWT  

---

<p align="center">
  <strong>WORKVERSE</strong>
  <br/>
  Connecting Talent. Empowering Collaboration. Simplifying Work.
</p>
