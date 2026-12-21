<div align="center">

# ❄️ WORKVERSE

## API DOCUMENTATION

**Developer Reference · Integration Guide · API Handbook**

*Discover. Collaborate. Deliver.*

A structured developer reference for integrating, testing, and maintaining clients that communicate with the Workverse REST API.

| Document | Workverse REST API |
|---|---|
| Audience | Frontend developers, backend developers, and integration engineers |
| API style | REST over HTTP |
| Data formats | JSON by default; selected endpoints return files or images |
| Authentication | JWT Bearer tokens on protected routes |
| Persistence | SQLite |
| Runtime | Node.js with Express |


![REST API](https://img.shields.io/badge/REST_API-Developer_Interface-38BDF8?style=for-the-badge)
![Backend](https://img.shields.io/badge/Backend-Node.js-818CF8?style=for-the-badge&logo=node.js&logoColor=white)
![Framework](https://img.shields.io/badge/Framework-Express-22D3EE?style=for-the-badge)
![Database](https://img.shields.io/badge/Database-SQLite-67E8F9?style=for-the-badge&logo=sqlite)
![Authentication](https://img.shields.io/badge/Security-JWT-6366F1?style=for-the-badge)

</div>

---

> **One platform. Endless possibilities.**
> Workverse brings clients, freelancers, projects, collaboration, and productivity together through a unified platform.

## Documentation Contents

| Section | Coverage |
|---|---|
| [01. Overview](#-01-overview) | Platform purpose and core capabilities |
| [02. System Architecture](#-02-system-architecture) | Architecture components and request lifecycle |
| [03. Getting Started](#-03-getting-started) | Prerequisites, installation, and local development |
| [04. Configuration](#-04-configuration) | Environment variables and runtime configuration |
| [05. API Fundamentals](#-05-api-fundamentals) | Base URL, HTTP methods, and request/response conventions |
| [06. Authentication](#-06-authentication) | JWT authentication and access requirements |
| [08. Error Handling](#-08-error-handling) | HTTP status codes and troubleshooting |
| [09. Integration Examples](#-09-integration-examples) | Fetch, authenticated requests, and error handling |
| [10. Database Overview](#-10-database-overview) | Persistence layer and database interactions |
| [11. Security Guidelines](#-11-security-guidelines) | Authentication, authorization, and data protection |
| [12. Testing](#-12-testing) | API validation objectives and workflow |
| [13. Project Structure](#-13-project-structure) | Repository organization |
| [14. Frequently Asked Questions](#-14-frequently-asked-questions) | Common integration questions |
| [15. Endpoint Directory](#-15-complete-api-endpoint-directory) | Consolidated endpoint and access matrix |
| [16–30. Core API Reference](#-16-system--service-endpoints) | System, account, project, delivery, finance, and integration routes |
| [31. Financial Export & Audit](#-31-financial-export--compliance-audit-endpoints) | Financial exports and audit-log operations |
| [32. Route Access Notes](#-32-route-access--implementation-notes) | Implementation-specific access observations |
| [33. Avatar & Profile Photo](#-33-avatar--profile-photo-endpoints) | Generated avatars and profile-photo uploads |
| [34. Operational Reference](#-34-operational-reference) | Runtime, configuration, rate limits, and response conventions |
| [35. Route Access & Integration](#-35-expanded-route-access--integration-reference) | Expanded route matrix and recommended request sequence |
| [36. Module-by-Module API Guide](#-36-expanded-module-by-module-api-guide) | Workflow-oriented endpoint guide |
| [37. API Discovery & OpenAPI](#-37-api-discovery-openapi--live-documentation) | Interactive documentation and specification access |
| [38. Testing & Operations](#-38-testing--operational-command-reference) | Verification commands and operational checks |
| [39. Data Handling Best Practices](#-39-data-handling--integration-best-practices) | Validation, response handling, and sensitive data |
| [40. Implementation Notes](#-40-implementation-verified-notes--documentation-limitations) | Verified behavior and documentation limitations |
| [42. Productivity Suite](#-42-productivity-suite) | Workspace, deadlines, time tracking, reviews, budgets, and proposal drafts |
| [43. Final Integration Checklist](#-43-final-integration-checklist) | Pre-integration verification checklist |

> **Navigation note:** Section numbering follows the existing backend documentation sequence. A missing section number is intentionally not renumbered so existing section references remain stable.

> **Implementation-first reference:** This guide records the API behavior documented from the current backend implementation. Treat route handlers and the live OpenAPI specification as authoritative whenever a request field, response shape, access rule, or runtime setting is not explicitly documented here. Examples are illustrative unless identified as implementation-specific.

---

# ◈ 01. OVERVIEW

## What is Workverse?

Workverse is a collaborative freelancing and project-management platform designed to bridge the gap between clients and skilled professionals.

The platform provides an integrated environment where users can discover opportunities, manage projects, collaborate with teams, track progress, handle project workflows, and manage their professional activities.

Its backend API acts as the communication layer between the frontend application and the platform's data and business logic.

### Core objectives

- Simplify freelancer and client interaction.

- Centralize project management.

- Support collaborative workflows.

- Improve task organization and tracking.

- Facilitate communication.

- Provide structured project lifecycle management.

- Offer a scalable foundation for future platform features.

---

## ✦ Core Modules

<table>

<tr>

<td width="50%">

### 🔐 Authentication

Identity verification, user registration, login, and protected resources.

</td>

<td width="50%">

### 👥 Talent Discovery

Discover freelancers, professionals, and potential collaborators.

</td>

</tr>

<tr>

<td>

### 📁 Project Management

Create, manage, organize, and monitor projects.

</td>

<td>

### 📋 Kanban Management

Manage tasks, workflow stages, and project progress.

</td>

</tr>

<tr>

<td>

### 🤝 Contracts

Manage agreements and contractual workflows.

</td>

<td>

### 💬 Communication

Enable communication between clients and freelancers.

</td>

</tr>

<tr>

<td>

### 💰 Payment & Wallet

Support payment-related and financial workflows.

</td>

<td>

### 🔔 Notifications

Keep users informed about activities and updates.

</td>

</tr>

<tr>

<td>

### ⏱️ Time Tracking

Track work duration and project activity.

</td>

<td>

### 📎 Deliverables

Organize and manage project submissions.

</td>

</tr>

</table>

---

# ◈ 02. SYSTEM ARCHITECTURE

## High-Level Architecture

```mermaid

flowchart TD

    A["👤 User"] --> B["🖥️ Frontend Application"]

    B --> C["🌐 REST API"]

    C --> D["⚙️ Express Server"]

    D --> E["🔐 Authentication Layer"]

    D --> F["🛣️ API Routes"]

    F --> G["🧠 Business Logic"]

    G --> H["🗄️ Database"]

    G --> I["📁 File Handling"]

    G --> J["🔔 Notification Services"]

```

### Architecture Components

| Component | Responsibility |

|---|---|

| Frontend | User interface and interaction |

| REST API | Communication between frontend and backend |

| Express Server | HTTP request handling |

| Authentication | Identity verification and authorization |

| API Routes | Endpoint organization |

| Business Logic | Application functionality |

| Database | Persistent data storage |

| Services | Specialized operations |

---

## Request Lifecycle

```mermaid

sequenceDiagram

    participant U as User

    participant F as Frontend

    participant A as API

    participant M as Middleware

    participant D as Database

    U->>F: Perform Action

    F->>A: HTTP Request

    A->>M: Validate Request

    M->>M: Authentication

    M->>A: Authorized Request

    A->>D: Database Operation

    D-->>A: Result

    A-->>F: JSON Response

    F-->>U: Update Interface

```

### How a request works

1. A user performs an action in the frontend.

2. The frontend creates an HTTP request.

3. The request is sent to the API.

4. Middleware validates the request.

5. Authentication is checked if required.

6. The backend processes the operation.

7. The database is queried or updated.

8. The API returns a JSON response.

9. The frontend updates its interface.

---

# ◈ 03. GETTING STARTED

## Prerequisites

Before running the application, make sure the following are installed:

| Requirement | Purpose |

|---|---|

| Node.js | JavaScript runtime |

| npm | Dependency management |

| Git | Version control |

| Code Editor | Development environment |

---

## Installation

### Step 1 — Clone the repository

```bash

git clone YOUR_REPOSITORY_URL

```

### Step 2 — Navigate to the project

```bash

cd freelance-project-axlero-main

```

### Step 3 — Navigate to the backend

```bash

cd backend

```

### Step 4 — Install dependencies

```bash

npm install

```

### Step 5 — Configure environment variables

Create the required environment configuration file.

```bash

touch .env

```

Add the configuration required by the backend.

### Step 6 — Start the backend

```bash

npm start

```

---

## Local Development

Once the backend is running, the API can be accessed through the configured local server.

```text

http://localhost:5000

```

> Replace the host and port with the values configured for your environment.

---

# ◈ 04. CONFIGURATION

## Environment Variables

Environment variables allow the application to be configured without hardcoding sensitive values into the source code.

| Variable | Description |

|---|---|

| `PORT` | Port on which the backend runs |

| `JWT_SECRET` | Secret used for JWT signing and verification |

| `NODE_ENV` | Application environment |

| `CORS_ORIGIN` | Allowed frontend origin for cross-origin requests |

| `WORKVERSE_DB_PATH` | Optional SQLite database file path (relative to the backend working directory when using `npm run dev`) |

### Example configuration

```env

PORT=5000

JWT_SECRET=replace-with-a-long-random-secret

NODE_ENV=development

CORS_ORIGIN=http://localhost:5173

WORKVERSE_DB_PATH=database.sqlite

```

> ⚠️ Never expose production secrets or commit sensitive credentials to GitHub. Set `JWT_SECRET` to a long, unpredictable value in production; do not rely on a placeholder or development fallback.

---

# ◈ 05. API FUNDAMENTALS

## Base URL

### Local Development

```text

http://localhost:5000

```

### API Prefix

```text

/api

```

> Confirm the exact prefix against your backend route registration.

---

## HTTP Methods

| Method | Purpose | Typical Usage |

|---|---|---|

| `GET` | Retrieve data | Fetch projects |

| `POST` | Create or execute | Create a project |

| `PUT` | Replace/update | Replace resource details |

| `PATCH` | Partially update | Update selected fields |

| `DELETE` | Remove | Delete a resource |

---

## Request Format

The API generally communicates using JSON.

```http

Content-Type: application/json

```

### Example JSON request

```json

{

  "name": "Website Development",

  "description": "Develop a modern web application"

}

```

---

## Response Format

API responses should be interpreted according to the actual response returned by each endpoint.

Example:

```json

{

  "success": true,

  "message": "Operation completed successfully",

  "data": {}

}

```

> Response structures may differ between endpoints. Refer to the individual endpoint documentation.

---

# ◈ 06. AUTHENTICATION

## Authentication Overview

Workverse uses authentication to identify users and protect resources that require access privileges.

Authentication establishes the identity of the user.

Authorization determines what the authenticated user is permitted to do.

### Authentication Flow

```mermaid

flowchart TD

    A["User"] --> B["Submit Credentials"]

    B --> C["Authentication API"]

    C --> D{"Valid Credentials?"}

    D -->|Yes| E["Generate Authentication Token"]

    E --> F["Return Token"]

    F --> G["Access Protected API"]

    D -->|No| H["Authentication Error"]

```

---

## JWT Authentication

JSON Web Tokens provide a mechanism for securely transmitting identity-related information.

A token is typically issued after successful authentication.

Protected endpoints may require the token to be included with each request.

### Authorization Header

```http

Authorization: Bearer YOUR_ACCESS_TOKEN

```

### Example

```bash

curl -X GET http://localhost:5000/api/protected-resource \

  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"

```

---

## Authentication Requirements

| Request Type | Authentication |

|---|---|

| Public endpoints | Not required |

| Protected endpoints | Required |

| User-specific endpoints | Required |

| Administrative endpoints | Required with appropriate authorization |

The actual authentication requirements must be verified for each endpoint.

---

# ◈ 08. ERROR HANDLING

## HTTP Status Codes

| Status Code | Name | Meaning |

|---|---|---|

| `200` | OK | Request completed successfully |

| `201` | Created | Resource successfully created |

| `204` | No Content | Successful request without response body |

| `400` | Bad Request | Invalid request |

| `401` | Unauthorized | Authentication required or invalid |

| `403` | Forbidden | Access denied |

| `404` | Not Found | Resource not found |

| `409` | Conflict | Request conflicts with current state |

| `422` | Unprocessable Entity | Validation failure |

| `429` | Too Many Requests | Rate limit exceeded |

| `500` | Internal Server Error | Server-side failure |

> Include only status codes that are actually used or handled by your application.

---

## Error Response

Example:

```json

{

  "success": false,

  "message": "Something went wrong"

}

```

Actual error formats may vary depending on the endpoint.

---

## Error Troubleshooting

| Error | Possible Cause | Resolution |

|---|---|---|

| `401 Unauthorized` | Missing or invalid token | Authenticate again |

| `403 Forbidden` | Insufficient permissions | Verify user authorization |

| `404 Not Found` | Incorrect URL or missing resource | Verify route and resource ID |

| `400 Bad Request` | Invalid payload | Check request body |

| `500 Internal Server Error` | Backend exception | Inspect server logs |

---

# ◈ 09. INTEGRATION EXAMPLES

## Example 1 — GET Request

```javascript

const response = await fetch(

  "http://localhost:5000/api/example"

);

const data = await response.json();

console.log(data);

```

---

## Example 2 — POST Request

```javascript

const response = await fetch(

  "http://localhost:5000/api/example",

  {

    method: "POST",

    headers: {

      "Content-Type": "application/json"

    },

    body: JSON.stringify({

      name: "Example"

    })

  }

);

const data = await response.json();

console.log(data);

```

---

## Example 3 — Authenticated Request

```javascript

const token = localStorage.getItem("token");

const response = await fetch(

  "http://localhost:5000/api/protected",

  {

    headers: {

      Authorization: `Bearer ${token}`

    }

  }

);

const data = await response.json();

console.log(data);

```

---

## Example 4 — Error Handling

```javascript

async function fetchData() {

  try {

    const response = await fetch(

      "http://localhost:5000/api/example"

    );

    if (!response.ok) {

      throw new Error(

        `HTTP Error: ${response.status}`

      );

    }

    const data = await response.json();

    console.log(data);

  } catch (error) {

    console.error(

      "API Request Failed:",

      error.message

    );

  }

}

```

---

# ◈ 10. DATABASE OVERVIEW

Workverse uses a persistence layer to store application information.

The database is responsible for maintaining application data such as:

- User records

- Projects

- Tasks

- Contracts

- Messages

- Notifications

- Financial records

- Teams

- Deliverables

### Database Interaction

```mermaid

flowchart TD

    A["API Request"] --> B["Business Logic"]

    B --> C["Validation"]

    C --> D["Database Query"]

    D --> E["Database"]

    E --> F["Query Result"]

    F --> G["Response Formatting"]

    G --> H["API Response"]

```

---

# ◈ 11. SECURITY GUIDELINES

## Authentication Security

- Protect authentication credentials.

- Use secure token handling.

- Validate authentication on protected routes.

- Prevent unauthorized access.

## Input Validation

- Validate request body.

- Validate query parameters.

- Validate path parameters.

- Reject malformed requests.

## Authorization

Authentication does not automatically grant permission to access every resource.

The backend should verify that the authenticated user is authorized to perform the requested action.

## Sensitive Information

Never expose:

- Passwords

- Private credentials

- JWT signing secrets

- Internal configuration

- Sensitive user information

- Database credentials

## Production Recommendations

- Use HTTPS.

- Use secure environment variables.

- Implement appropriate rate limiting.

- Validate all incoming data.

- Use secure authentication practices.

- Maintain error logging.

- Avoid exposing internal stack traces.

---

# ◈ 12. TESTING

## Testing Objectives

API testing should verify:

- Successful requests

- Authentication

- Authorization

- Request validation

- Database interactions

- Response structure

- Error handling

- Edge cases

## Testing Workflow

```mermaid

flowchart TD

    A["Prepare Test Environment"] --> B["Send API Request"]

    B --> C["Validate Response"]

    C --> D["Verify Database"]

    D --> E["Test Error Conditions"]

    E --> F["Record Results"]

```

## Example Test Checklist

- [ ] Registration works

- [ ] Login works

- [ ] Invalid credentials are rejected

- [ ] Protected endpoints require authentication

- [ ] Unauthorized users cannot access restricted resources

- [ ] Request validation works

- [ ] CRUD operations function correctly

- [ ] Database updates are correct

- [ ] Error responses are handled correctly

---

# ◈ 13. PROJECT STRUCTURE

The project is organized into frontend and backend components.

```text

WORKVERSE/

│

├── backend/

│   ├── routes/

│   ├── middleware/

│   ├── controllers/

│   ├── services/

│   ├── database/

│   ├── models/

│   ├── utils/

│   └── server.js

│

├── frontend/

│   ├── src/

│   │   ├── components/

│   │   ├── pages/

│   │   ├── services/

│   │   ├── hooks/

│   │   └── utils/

│   │

│   └── public/

│

├── docs/

│   └── API_DOCUMENTATION.md

│

├── README.md

│

└── package.json

```

> The tree above is illustrative. Update it to reflect the exact repository structure.

---

# ◈ 14. FREQUENTLY ASKED QUESTIONS

<details>

<summary><strong>How do I access the API locally?</strong></summary>

Start the backend server and use the configured localhost URL.

</details>

<details>

<summary><strong>Why am I receiving a 401 response?</strong></summary>

The request may be missing a valid authentication token. Check the authorization header and ensure your token is valid.

</details>

<details>

<summary><strong>Why am I receiving a 404 response?</strong></summary>

Verify the endpoint URL, route prefix, resource identifier, and HTTP method.

</details>

<details>

<summary><strong>Can I access protected endpoints without logging in?</strong></summary>

Protected endpoints require valid authentication and, where applicable, sufficient authorization.

</details>

<details>

<summary><strong>How should I handle API errors?</strong></summary>

Check the HTTP status code and response body. Use appropriate error handling in your client application.

</details>

---

# ◈ 15. COMPLETE API ENDPOINT DIRECTORY

This section provides a consolidated reference of the API routes currently exposed by the Workverse backend. It complements the module walkthrough above by making it easier to locate an endpoint, understand its access requirements, and identify the operation it performs.

> **Important:** This directory reflects the route handlers implemented in `backend/server.js`. The endpoint names, HTTP methods, and authentication requirements below are based on the current backend code.

## ✦ Endpoint Summary

| Module | Method | Endpoint | Access |
|---|---|---|---|
| System | GET | / | Public |
| Documentation | GET | /docs, /docs/, /api/docs, /api-docs, /swagger | Public |
| Documentation | GET | /openapi.json, /api/openapi.json | Public |
| System | GET | /api | Public |
| System | GET | /api/health | Public |
| System | GET | /api/system/metrics | Public |
| System | GET | /api/stats | Public |
| Avatar | GET | /api/avatar | Public |
| Avatar | GET | /api/avatar/photo/:userId | Public |
| Avatar | PUT | /api/auth/avatar | JWT required |
| Authentication | POST | /api/auth/register | Public / rate-limited |
| Authentication | POST | /api/auth/login | Public / rate-limited |
| Authentication | GET | /api/auth/me | JWT required |
| Authentication | PATCH | /api/auth/profile | JWT required |
| Authentication | POST | /api/auth/forgot-password | Public / rate-limited |
| Settings | GET | /api/settings | Public |
| Settings | PUT | /api/settings | JWT required |
| Talent | GET | /api/talents | Public |
| Talent | GET | /api/talents/:id | Public |
| Projects | GET | /api/projects | Optional JWT |
| Projects | GET | /api/projects/:id | Public |
| Projects | POST | /api/projects | JWT + client role |
| Projects | PATCH | /api/projects/:id | JWT required |
| Projects | DELETE | /api/projects/:id | JWT required |
| Kanban | GET | /api/kanban | JWT required |
| Kanban | POST | /api/kanban | JWT required |
| Kanban | PATCH | /api/kanban/:id/column | JWT required |
| Kanban | DELETE | /api/kanban/:id | JWT required |
| Contracts | GET | /api/contracts | JWT required |
| Contracts | GET | /api/contracts/:id | JWT required (contract participant) |
| Contracts | POST | /api/contracts | JWT + client role |
| Contracts | PATCH | /api/contracts/:id | JWT required (contract participant) |
| Proposals | GET | /api/proposals | JWT required |
| Proposals | POST | /api/proposals | JWT + freelancer role |
| Proposals | PATCH | /api/proposals/:id/status | JWT required |
| Time Tracking | POST | /api/time/log | JWT + freelancer role |
| Time Tracking | GET | /api/time/logs | JWT required |
| Wallet | GET | /api/wallet | JWT required |
| Wallet | POST | /api/wallet/withdraw | JWT required; payouts disabled (`503`) |
| Messages | GET | /api/messages | JWT required |
| Messages | POST | /api/messages | JWT required |
| Files | GET | /api/files | JWT required |
| Files | POST | /api/files | JWT required |
| Files | GET | /api/files/:id/download | JWT required |
| Files | DELETE | /api/files/:id | JWT required |
| Team | GET | /api/team | JWT required |
| Team | POST | /api/team | JWT + client role |
| Payments | GET | /api/payments | JWT required |
| Payments | PATCH | /api/payments/:id/release | JWT required |
| Disputes | GET | /api/disputes | JWT required |
| Disputes | POST | /api/disputes | JWT required |
| Pricing | GET | /api/pricing | Public |
| Subscriptions | POST | /api/subscriptions | JWT required |
| Billing | GET | /api/billing/config | Public |
| Billing | POST | /api/billing/checkout | JWT required |
| Billing | GET | /api/billing/receipts | JWT required |
| Resources | GET | /api/resources | Public |
| Bookmarks | GET | /api/bookmarks | JWT required |
| Bookmarks | POST | /api/bookmarks/toggle | JWT required |
| Newsletter | POST | /api/newsletter | Public |
| Search | GET | /api/search | Public |
| Notifications | GET | /api/notifications | JWT required |
| Notifications | PATCH | /api/notifications/read-all | JWT required |
| Notifications | PATCH | /api/notifications/:id/read | JWT required |
| Notifications | DELETE | /api/notifications/:id | JWT required |
| Workspace Export | GET | /api/workspace/export | JWT required |
| Finance Export | GET | /api/finances/export | JWT required |
| Audit Logs | GET | /api/audit-logs | JWT required |
| Audit Logs | POST | /api/audit-logs | JWT required |
---

# ◈ 16. SYSTEM & SERVICE ENDPOINTS

## 16.1 Root Service Information

### `GET /`

Returns service metadata and database statistics. If the request accepts HTML, the server responds with the dashboard view; otherwise, a JSON service response is returned.

**Response information includes:**

- Service name

- Documentation URL

- OpenAPI specification URL

- Database statistics

## 16.2 API Information

### `GET /api`

Provides a JSON overview of the API, documentation locations, and database statistics. This endpoint is useful for quick discovery when integrating a client.

## 16.3 Health Check

### `GET /api/health`

Checks whether the backend is responding and whether SQLite can execute a basic database query.

**Response fields:** `status`, `database`, `message`, `port`, `uptimeSeconds`, and `timestamp`.

A successful health check indicates that the server is reachable and its database ping completed successfully.

## 16.4 System Telemetry

### `GET /api/system/metrics`

Returns operational metrics for the running Node.js process and database.

| Field | Description |

|---|---|

| `uptime.seconds` | Process uptime in seconds |

| `uptime.formatted` | Human-readable uptime |

| `memory.rssMB` | Resident memory size in MB |

| `memory.heapTotalMB` | Allocated JavaScript heap in MB |

| `memory.heapUsedMB` | Heap currently used in MB |

| `memory.externalMB` | External memory usage in MB |

| `system.platform` | Operating system platform |

| `system.arch` | CPU architecture |

| `system.nodeVersion` | Node.js runtime version |

| `system.pid` | Process identifier |

| `database.engine` | SQLite engine and persistence mode |

| `database.healthy` | Database ping result |

| `timestamp` | Metric collection time |

## 16.5 Database Statistics

### `GET /api/stats`

Returns the database statistics calculated by the backend, including row-count information for supported tables. Use this endpoint for administrative or dashboard-level summaries rather than retrieving individual records.

---

# ◈ 17. AUTHENTICATION & ACCOUNT WORKFLOWS

## 17.1 Registration

### `POST /api/auth/register`

Creates a user account.

**Request body**

```json

{

  "name": "Riya Kapoor",

  "email": "riya@example.com",

  "password": "password123",

  "role": "freelancer"

}

```

**Validation rules currently applied**

- `name` must be present and non-empty.

- `email` must contain an `@` character.

- `password` must contain at least six characters.

- `role` must be `client` or `freelancer`; when omitted, it defaults to `client`.

- Email is trimmed and normalized to lowercase before storage.

**Expected outcomes**

- `201 Created` when account creation succeeds.

- `400 Bad Request` when validation fails.

- `409 Conflict` when the email is already registered.

- `429 Too Many Requests` when the authentication rate limiter blocks the request.

## 17.2 Login

### `POST /api/auth/login`

Authenticates the supplied credentials and returns a JWT token for subsequent protected calls.

**Request body**

```json

{

  "email": "riya@example.com",

  "password": "password123",

  "role": "freelancer"

}

```

The client should store the returned token securely and attach it to protected requests as a Bearer token. Login attempts are rate-limited.

## 17.3 Current User

### `GET /api/auth/me`

Requires a valid JWT. Returns the authenticated account/profile information associated with the token. This endpoint is useful when restoring a session after a page refresh.

## 17.4 Update User Profile

### `PATCH /api/auth/profile`

Updates the profile information associated with the currently authenticated user. A valid JWT is required.

**Request headers**

```http
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json
```

**Request body**

```json
{
  "name": "Riya Kapoor",
  "title": "UI/UX Designer",
  "avatar": "https://example.com/avatar.png",
  "hourlyRate": 35,
  "location": "Kolkata, India",
  "about": "Product designer and researcher",
  "skills": ["Figma", "Prototyping"],
  "available": true
}
```

The supported fields are `name`, `title`, `avatar`, `hourlyRate`, `location`, `about`, `skills`, and `available`. The profile handler updates the user record and, for freelancer accounts, the associated talent record. `name` cannot be empty and `hourlyRate` must be between `0` and `10,000`.

**Expected outcomes**

- `200 OK` when the profile is updated, returning `{ "success": true, "user": ... }`.
- `400 Bad Request` when the name or hourly rate is invalid.
- `401 Unauthorized` when authentication is missing.
- `403 Forbidden` when the supplied token is invalid or expired.
- `500 Internal Server Error` when the update fails.

## 17.5 Password Reset Request

### `POST /api/auth/forgot-password`

Accepts an email address and queues or records a password-reset verification request. This route is rate-limited. The current API documents a reset-request workflow; clients should not assume a password is changed directly by this endpoint.

**Request body**

```json

{

  "email": "riya@example.com"

}

```

## 17.6 Settings

### `GET /api/settings`

Returns the current settings object used by the application.

### `PUT /api/settings`

Updates workspace and notification preferences. The route requires JWT authentication.

**Example request**

```json

{

  "workspaceName": "Workverse Studio",

  "billingEmail": "billing@example.com",

  "autoEscrowRelease": true
}

```

Settings may include workspace identity, billing preferences, notification behavior, and related configuration supported by the backend. Send only fields supported by the current implementation.

---

# ◈ 18. TALENT & PROJECT DISCOVERY

## 18.1 Talent Directory

### `GET /api/talents`

Returns the talent directory. Optional query parameters can narrow the result:

| Parameter | Description |

|---|---|

| `search` | Search term used to filter talent results |

| `category` | Category or specialization filter |

**Example**

```http

GET /api/talents?search=design&category=UI%2FUX

```

## 18.2 Talent Profile

### `GET /api/talents/:id`

Returns the talent profile matching the supplied identifier. If no matching profile is available, the endpoint returns a not-found response.

## 18.3 Project Directory

### `GET /api/projects`

Returns project listings. Query parameters support filtering:

| Parameter | Description |

|---|---|

| `status` | Filter by project status; defaults to the API's all-status view |

| `search` | Search project text/details |

## 18.4 Project Details

### `GET /api/projects/:id`

Returns a single project by identifier, including its project details and related data provided by the backend.

## 18.5 Create Project

### `POST /api/projects`

Creates a project listing. Authentication is required.

**Example request**

```json

{

  "title": "Realtime Telemetry API",

  "category": "Web Development",

  "description": "Build a telemetry service for a web application.",

  "budget": "$2,400",

  "milestones": [
    { "name": "Design", "percent": 40 },
    { "name": "Delivery", "percent": 60 }
  ]

}

```

The server validates and creates the project using the supplied project brief information. A successful creation returns the created project and a `201`-style response.

`milestones` is optional. When supplied, it must contain at most ten phases with nonempty names and integer percentages totaling 100. The phases are saved and returned with project records.

## 18.6 Update Project

### `PATCH /api/projects/:id`

Updates supported properties of an existing project. Authentication is required. Use the project identifier in the URL and include the fields to be changed in the JSON body.

Project owners can replace the complete milestone plan by sending a validated `milestones` array. Send an empty array to remove the plan.

## 18.7 Delete Project

### `DELETE /api/projects/:id`

Deletes a project record identified by its ID. Authentication is required. Clients should refresh their project list after a successful deletion.

---

# ◈ 19. KANBAN & DELIVERY WORKFLOW

## 19.1 Retrieve Kanban Cards

### `GET /api/kanban`

Returns the Kanban cards available to the authenticated workspace. Authentication is required.

## 19.2 Create Kanban Card

### `POST /api/kanban`

Creates a new task card.

**Example request**

```json

{

  "title": "Implement authentication flow",

  "projectId": "project-001",

  "column": "To Do",

  "priority": "High"

}

```

The exact accepted fields depend on the task creation handler. Include the title and only properties supported by the backend.

## 19.3 Move Card Between Columns

### `PATCH /api/kanban/:id/column`

Updates the column or workflow stage for the specified card. This endpoint is intended for Kanban drag-and-drop interactions.

**Example request**

```json

{

  "column": "In Progress"

}

```

## 19.4 Delete Card

### `DELETE /api/kanban/:id`

Removes a Kanban card by ID. Authentication is required.

---

# ◈ 20. CONTRACTS, PROPOSALS & HIRING

## 20.1 Contracts

### `GET /api/contracts`

Returns contract records available to the authenticated user/workspace.

### `POST /api/contracts`

Creates a contract or hiring agreement from the submitted contract details. The endpoint is protected by JWT authentication. Ensure that the request contains the contract fields required by the backend handler.

### `GET /api/contracts/:id`

Retrieves single contract details along with linked project summary information. Requires JWT authentication and authorization as either the contract's client or assigned freelancer.

### `PATCH /api/contracts/:id`

Updates contract milestone progress percentage (`0`–`100`), delivery status (`In Progress`, `In Review`, `Completed`, `Paused`, `Cancelled`), or current milestone notes. Requires JWT authentication and participant authorization. Automatically records an audit trail event.

## 20.1.1 Milestone Delivery & Review

The delivery workflow uses the contract's existing `current_milestone` representation. A milestone ID may be the stable generated ID returned by the backend, the exact milestone name, or `current` for the active contract milestone.

### `POST /api/contracts/:contractId/milestones/:milestoneId/submissions`

Allows only the freelancer assigned to the contract to submit a milestone. The JSON body requires a non-empty `description` (maximum 5000 characters) and may include `fileIds` from the existing project file repository:

```json
{
  "description": "Completed the responsive dashboard and API integration.",
  "fileIds": ["f-demo-1"]
}
```

The endpoint rejects duplicate submissions awaiting review, already approved milestones, invalid files, and files outside the contract project. It creates a versioned submission, then attempts to record an audit event and send a client notification after the submission is committed.

### `GET /api/contracts/:contractId/milestones/:milestoneId/submissions`

Returns the active milestone metadata and complete submission history for the contract's client or assigned freelancer. Submissions include version, description, status, timestamps, attachments, and review details.

### `GET /api/milestone-submissions/:submissionId`

Returns one submission to an authorized contract participant. Attachments are returned without embedded file content; use the existing file download endpoint.

### `POST /api/milestone-submissions/:submissionId/reviews`

Allows only the contract owner to approve or request revisions. Decisions are restricted to `Approved` or `Revision Requested`.

```json
{
  "decision": "Revision Requested",
  "comment": "Please add final API error states and test evidence."
}
```

Revision comments are mandatory and meaningful. Approved and already reviewed submissions cannot be reviewed again. Approval records review state only and does not release escrow.

Status transitions are:

- Freelancer submission: `Submitted`
- Client approval: `Approved`
- Client revision request: `Revision Requested`
- Freelancer resubmission after revision: new version with `Submitted`

## 20.2 Proposals

### `GET /api/proposals`

Returns proposal records for the authenticated workspace.

### `POST /api/proposals`

Creates a proposal submission. The request body should contain the proposal details accepted by the current server handler.

## 20.3 Proposal Status

### `PATCH /api/proposals/:id/status`

Updates the status of an existing proposal. Use the proposal ID in the route and the status value in the JSON request body. Authentication is required.

---

# ◈ 21. TIME TRACKING

## 21.1 Create Time Log

### `POST /api/time/log`

Creates a time-log entry for an authenticated user. This is used to persist tracked work sessions.

## 21.2 Retrieve Time Logs

### `GET /api/time/logs`

Returns time-log entries for the authenticated workspace/user context. Use this endpoint to populate activity history, timesheets, and reporting screens.

---

# ◈ 22. WALLET, PAYMENTS & WITHDRAWALS

## 22.1 Wallet Summary

### `GET /api/wallet`

Returns wallet information associated with the authenticated account, including balance and related wallet data provided by the backend.

## 22.2 Withdrawal Request

### `POST /api/wallet/withdraw`

Payouts are not configured. Authenticated requests return `503` with `Payouts are not configured. No withdrawal or balance change was made.` No withdrawal request is recorded and no balance changes.

## 22.3 Payment Records

### `GET /api/payments`

Returns payment records associated with the authenticated context.

## 22.4 Release Escrow Payment

### `PATCH /api/payments/:id/release`

Records a demo milestone release for a payment owned by the authenticated client. The payment must be in `In Escrow` or `Pending Approval` status; disputed, unfunded, and already released records are rejected. The simulated release updates the payment status and, when a registered recipient exists, the recipient's demo wallet ledger in one database transaction. No real funds move.

---

## 22.5 Contract Disputes

### `GET /api/disputes`

Returns disputes where the authenticated user opened the dispute or is the other contract participant. Results are ordered by creation date, newest first, and include the associated contract title where available.

### `POST /api/disputes`

Opens a dispute for a contract in which the authenticated user participates.

**Request body**

```json
{
  "contractId": "cnt-1",
  "reason": "Deliverable mismatch",
  "notes": "The submitted deliverable does not meet the agreed requirements."
}
```

The handler accepts `contractId` or, when an ID is not supplied, `contractTitle` to identify the contract. `reason` is required and `notes` is optional. The endpoint verifies contract participation, creates the dispute with `Open` status, marks eligible unreleased payments for the contract as `Disputed`, and notifies the other participant.

**Expected outcomes**

- `201 Created` when the dispute is opened.
- `400 Bad Request` when the reason is missing.
- `403 Forbidden` when the user is not a participant in the contract.
- `404 Not Found` when the contract cannot be found.
- `500 Internal Server Error` when dispute creation fails.

---

# ◈ 23. MESSAGING, FILES & TEAM COLLABORATION

## 23.1 Messages

### `GET /api/messages`

Returns message records for the authenticated user/workspace. The frontend can use this to load the conversation view.

Each thread includes an `unread` count for the current user. Messages sent by that user do not increase the count.

### `PATCH /api/messages/:id/read`

Marks all currently received messages in one conversation as read for the authenticated participant. Other users receive `403 Forbidden`.

### `POST /api/messages`

Creates or sends a message. Authentication is required. The JSON request must include the message content and relevant recipient/conversation information accepted by the server.

## 23.2 Files & Deliverables

### `GET /api/files`

Returns file/deliverable metadata available to the authenticated workspace.

### `POST /api/files`

Creates a file/deliverable record. The current endpoint is protected; it should not be assumed to upload arbitrary binary file content unless the implementation explicitly supports that payload.

### `GET /api/files/:id/download`

Downloads the uploaded content associated with a file record. A valid JWT is required. The requesting user must be the file uploader or have access to the associated project.

**Path parameter**

| Parameter | Type | Required | Description |
|---|---|---|---|
| `id` | string | Yes | Identifier of the file record |

**Expected behavior**

- Returns `404 Not Found` when the file does not exist or when a legacy file has no uploaded content.
- Returns `403 Forbidden` when the user does not own the file and cannot access its project.
- Sends the decoded file content with the stored MIME type and an attachment filename when access is allowed.
- Returns `500 Internal Server Error` if the download fails.

### `DELETE /api/files/:id`

Deletes the specified file/deliverable record. Authentication is required.

## 23.3 Team

### `GET /api/team`

Returns team members or team records for the authenticated context.

### `POST /api/team`

Adds a team record/member using the fields supported by the backend handler. Authentication is required.

---

# ◈ 24. PLATFORM CATALOG & SUBSCRIPTIONS

## 24.1 Pricing

### `GET /api/pricing`

Returns pricing plan/catalog information. This endpoint is public and can be used to render the pricing page.

## 24.2 Subscription

### `POST /api/subscriptions`

Creates a subscription record or initiates the subscription workflow for the authenticated account. Authentication is required.

## 24.3 Billing Configuration

### `GET /api/billing/config`

Returns the billing provider configuration exposed by the application. The current implementation reports a demo provider, USD currency, and simulation mode.

**Example response**

```json
{
  "provider": "demo",
  "configured": true,
  "currency": "USD",
  "simulation": true
}
```

## 24.4 Demo Subscription Checkout

### `POST /api/billing/checkout`

Activates a paid demo subscription for the authenticated user. This workflow simulates checkout and does not process a real payment.

**Request body**

```json
{
  "planId": "pro",
  "billingCycle": "monthly",
  "paymentMethod": "demo_card"
}
```

Supported paid plans are `pro`, `team`, and `business`. The billing cycle must be `monthly` or `yearly`, and the payment method must be `demo_card`. The backend calculates the amount from the selected pricing record, creates a demo receipt, and updates the user's subscription within a database transaction.

**Expected outcomes**

- `201 Created` when the demo subscription is activated.
- `400 Bad Request` when the plan, billing cycle, or payment method is invalid.
- `401 Unauthorized` when authentication is missing.
- `404 Not Found` when the selected plan does not exist.
- `500 Internal Server Error` when checkout cannot be completed.

The response includes `success`, `simulation`, `receipt`, and a message confirming that no real payment was made.

## 24.5 Billing Receipts

### `GET /api/billing/receipts`

Returns demo payment receipts belonging to the authenticated user, ordered by creation date and receipt identifier in descending order. Each receipt includes its identifier, plan, billing cycle, amount in cents, currency, status, and creation timestamp.

## 24.6 Resources

### `GET /api/resources`

Returns the platform resources/catalog entries. The endpoint can be used to populate resource discovery pages.

## 24.7 Bookmarks

### `GET /api/bookmarks`

Returns the authenticated user's bookmarked items.

### `POST /api/bookmarks/toggle`

Adds or removes a bookmark based on the item details supplied to the endpoint. Authentication is required. The frontend should interpret the response as the updated bookmark state rather than blindly adding a duplicate.

## 24.8 Newsletter

### `POST /api/newsletter`

Accepts newsletter subscription information. This route is public; validate user-provided email input on the client and handle server validation errors.

---

# ◈ 25. SEARCH & NOTIFICATIONS

## 25.1 Unified Search

### `GET /api/search`

Searches across supported platform content such as talents, projects, and resources.

| Parameter | Description |

|---|---|

| `q` | Search keyword or phrase |

**Example**

```http

GET /api/search?q=react

```

## 25.2 Notifications

### `GET /api/notifications`

Returns notifications associated with the authenticated user.

### `PATCH /api/notifications/read-all`

Marks all notifications in the authenticated context as read.

### `PATCH /api/notifications/:id/read`

Marks one notification as read.

### `DELETE /api/notifications/:id`

Deletes a notification by ID.

Notifications should be fetched after authentication and refreshed after relevant actions. The read endpoints allow the client to keep the notification UI synchronized with backend state.

---

# ◈ 26. WORKSPACE EXPORT

## 26.1 Export Workspace Data

### `GET /api/workspace/export`

Provides the workspace export response as implemented by the backend. Clients should handle the returned content type and response body appropriately. This endpoint is currently not protected by the authentication middleware in the route declaration, so integrations should treat the export as sensitive and avoid exposing it publicly through a frontend proxy or shared link.

---

# ◈ 27. REQUEST & RESPONSE EXAMPLES

The following examples demonstrate the standard request structure used by the API. Replace the base URL, identifiers, and values with those belonging to your environment.

## 27.1 Authenticated Request

```bash

curl -X GET http://localhost:5000/api/auth/me \

  -H "Authorization: Bearer YOUR_JWT_TOKEN" \

  -H "Accept: application/json"

```

## 27.2 Create a Project

```bash

curl -X POST http://localhost:5000/api/projects \

  -H "Authorization: Bearer YOUR_JWT_TOKEN" \

  -H "Content-Type: application/json" \

  -d '{

    "title": "Realtime Telemetry API",

    "category": "Web Development",

    "description": "Build a telemetry service for a web application.",

    "budget": "$2,400"

  }'

```

## 27.3 Move a Kanban Card

```bash

curl -X PATCH http://localhost:5000/api/kanban/CARD_ID/column \

  -H "Authorization: Bearer YOUR_JWT_TOKEN" \

  -H "Content-Type: application/json" \

  -d '{"column":"In Progress"}'

```

## 27.4 Mark a Notification as Read

```bash

curl -X PATCH http://localhost:5000/api/notifications/NOTIFICATION_ID/read \

  -H "Authorization: Bearer YOUR_JWT_TOKEN"

```

## 27.5 Search the Platform

```bash

curl "http://localhost:5000/api/search?q=react" \

  -H "Accept: application/json"

```

---

# ◈ 28. INTEGRATION CHECKLIST

Before connecting a frontend, mobile client, or external integration, verify the following:

- [ ] Base URL is configured for the target environment.

- [ ] Requests sending JSON include `Content-Type: application/json`.

- [ ] JWT-protected requests include `Authorization: Bearer <token>`.

- [ ] Login and registration errors are handled without assuming a successful response.

- [ ] IDs returned by the backend are used rather than hard-coded sample identifiers.

- [ ] List views handle empty arrays and missing optional values.

- [ ] Create/update/delete operations refresh or update the corresponding UI state.

- [ ] Requests that can be rate-limited handle `429 Too Many Requests` gracefully.

- [ ] Sensitive values and tokens are not written to logs or committed to source control.

- [ ] The client does not assume that every endpoint is role-restricted unless the server enforces it.

- [ ] The client handles network failures, server errors, and malformed/unexpected responses.

- [ ] Exported workspace data is treated as sensitive.

---

# ◈ 29. API DOCUMENTATION & SPECIFICATION ACCESS

The backend exposes its documentation interface and OpenAPI document directly through the server.

| Resource | URL |

|---|---|

| Interactive API documentation | `http://localhost:5000/docs` |

| Alternative documentation route | `http://localhost:5000/api/docs` |

| OpenAPI JSON | `http://localhost:5000/openapi.json` |

| OpenAPI JSON alternative | `http://localhost:5000/api/openapi.json` |

The OpenAPI JSON can be imported into compatible API clients and documentation tools. The interactive documentation page is generated from the backend's OpenAPI specification, allowing developers to inspect available operations and request examples.

---

# ◈ 30. FINAL NOTES

Workverse is organized around connected workflows: account access, talent discovery, project creation and management, proposal and contract handling, task execution, time tracking, collaboration, payments, and workspace utilities.

For the most accurate behavior of individual endpoints, use the route implementation in `backend/server.js` together with the OpenAPI specification exposed by the running backend. Request examples in this guide are illustrative and should be adapted to the exact fields accepted by each handler.

> **Build with clarity. Integrate with confidence. Deliver with Workverse.**

---

# ◈ 31. FINANCIAL EXPORT & COMPLIANCE AUDIT ENDPOINTS

This section documents the additional financial-export and audit-log routes implemented in the current backend. These endpoints are useful for reporting, traceability, operational review, and integration workflows.

## 31.1 Financial Transactions & Escrow CSV Export

### `GET /api/finances/export`

Generates a CSV export containing wallet transaction records and escrow payment records. The export is assembled from the `wallet_transactions` and `payments` tables and ordered by the most recent transaction/payment first.

**Export contents**

| Column | Description |

|---|---|

| `Section` | Identifies the record as a Wallet Transaction or Escrow Payment |

| `Record ID` | Identifier of the transaction or payment record |

| `Date` | Record creation/payment date where available |

| `Entity / Recipient` | User or recipient associated with the record |

| `Type / Milestone` | Transaction type or milestone/project description |

| `Amount ($)` | Monetary amount formatted for the CSV output |

| `Status` | Transaction/payment status |

| `Method / Reference Note` | Payment method, reference, or contextual note |

**Expected behavior**

- Wallet transactions are exported as individual rows.

- Escrow payments are exported as individual rows.

- CSV values are quoted and embedded quotation marks are escaped to help preserve valid CSV formatting.

- The response is intended for downloading and reviewing financial records.

- If export generation fails, the server responds with `500 Internal Server Error` and an error message.

**Example usage**

```http

GET /api/finances/export

```

The route requires JWT authentication. The backend scopes the export to the authenticated user; treat the resulting financial data as sensitive.

## 31.2 Retrieve Audit Logs

### `GET /api/audit-logs`

Returns audit events, with optional filters to narrow the records by action, entity type, or user. Results are sorted by timestamp in descending order, so the newest events appear first.

**Query parameters**

| Parameter | Type | Required | Description |

|---|---|---|---|
| `action` | string | No | Filters records by the exact action value |
| `entity_type` | string | No | Filters records by entity type |
| `limit` | integer | No | Maximum number of records to return; defaults to `50` and is capped at `200` |

**Example request**

```http

GET /api/audit-logs?action=project_created&entity_type=project&limit=25

```

**Expected behavior**

- Filters are combined when more than one filter is supplied.

- Results are ordered newest-first.

- The default result limit is `50`.

- The requested limit is capped at `200`.

- If retrieval fails, the server returns `500 Internal Server Error`.

## 31.3 Create an Audit Event

### `POST /api/audit-logs`

Records an audit event containing an action, entity type, optional entity identifier, and optional details. The handler uses the authenticated user when available; otherwise, it records the actor as `anonymous`.

**Request body**

```json

{

  "action": "project_updated",

  "entity_type": "project",

  "entity_id": 42,

  "details": "Project status changed to active"

}

```

| Field | Required | Description |

|---|---|---|

| `action` | Yes | Action being recorded |

| `entity_type` | Yes | Type of object or entity involved |

| `entity_id` | No | Identifier of the affected entity |

| `details` | No | Additional contextual information |

**Expected outcomes**

- `201 Created` when the audit event is recorded successfully, returning `success` and the new log `id`.

- `400 Bad Request` when either `action` or `entity_type` is missing.

- `500 Internal Server Error` if the audit event cannot be written.

**Example response**

```json

{

  "success": true,

  "id": 128

}

```

Both audit-log retrieval and creation require JWT authentication. Audit events should still be treated as sensitive operational records, and client-supplied details should not replace trusted server-side audit events.

---

# ◈ 32. ROUTE ACCESS & IMPLEMENTATION NOTES

The endpoint directory and route descriptions are based on the current `backend/server.js` implementation. Access labels distinguish public routes, optional authentication, JWT-protected routes, and routes with additional role requirements.

| Endpoint | Current implementation note |

|---|---|

| `GET /api/settings` | Public route; returns settings in the current implementation |

| `GET /api/workspace/export` | Requires JWT authentication |

| `GET /api/finances/export` | Requires JWT authentication |

| `GET /api/audit-logs` | Requires JWT authentication |

| `POST /api/audit-logs` | Requires JWT authentication |

Project creation, contract creation, proposal creation, time logging, and team creation also enforce role-specific access checks. File download and deletion apply ownership or project-access checks. Continue reviewing authorization and resource ownership whenever routes are changed.

## Final Integration Reminder

Before integrating, verify the request fields and response shape against the live backend's OpenAPI specification and route handlers. The API documentation is intended as a developer reference; the current implementation remains the source of truth for endpoint behavior.

> **Keep your workflows connected. Keep your integrations clear. Keep building with Workverse.**

---

## Documentation Disclaimer

This guide is a developer reference, not a guarantee that every endpoint is production-ready. Endpoint availability, access rules, request validation, and response formats should be verified against the running backend and its OpenAPI specification.

<div align="center">

**❄️ WORKVERSE**
*Discover. Collaborate. Deliver.*

<sub>API Documentation · Developer Reference</sub>

</div>


---

# ◈ 33. AVATAR & PROFILE PHOTO ENDPOINTS

Workverse supports both generated SVG avatars and user-uploaded profile photos. Generated avatars are useful as lightweight placeholders, while uploaded photos are stored by the backend and associated with the authenticated account.

## 33.1 Generate an Avatar

### `GET /api/avatar`

Returns an SVG avatar generated from a seed value. This endpoint is public and returns an image rather than a JSON object.

**Query parameters**

| Parameter | Type | Required | Description |
|---|---|---|---|
| `seed` | string | No | Text used to generate the avatar. Defaults to `Member` and is limited to the first 80 characters. |
| `style` | string | No | Optional style selector passed to the avatar renderer. Supported values depend on `backend/avatar.js`. |

**Example request**

```http
GET /api/avatar?seed=Alex&style=adventurer
Accept: image/svg+xml
```

**Response**

- Content type: `image/svg+xml; charset=utf-8`
- Cache policy: `public, max-age=86400`
- Response body: SVG markup (not JSON)

The `style` parameter is delegated to the avatar renderer. Consult `backend/avatar.js` for the exact supported style values rather than assuming arbitrary values are valid.

## 33.2 Retrieve a User's Profile Photo

### `GET /api/avatar/photo/:userId`

Returns the stored profile photo for the specified user identifier. The route is public in the current implementation.

**Path parameter**

| Parameter | Type | Required | Description |
|---|---|---|---|
| `userId` | string / number | Yes | Identifier of the account whose profile photo should be retrieved. |

**Example request**

```http
GET /api/avatar/photo/12
```

**Successful response**

The response body contains the raw image bytes. The `Content-Type` header is set to the MIME type stored with the photo, and the response uses `Cache-Control: no-store`.

**Error response**

```json
{
  "error": "Profile photo not found"
}
```

A missing photo returns `404 Not Found`. Because this route is public, clients should not treat the URL as an access-control boundary for private profile information.

## 33.3 Upload or Replace the Authenticated User's Profile Photo

### `PUT /api/auth/avatar`

Uploads a profile photo for the currently authenticated user. The route accepts a base64-encoded image and a MIME type. It updates the stored photo and the avatar URL associated with the user's account (and talent profile, where applicable).

**Authentication:** JWT required.

**Request headers**

```http
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
```

**Request body**

```json
{
  "mimeType": "image/jpeg",
  "contentBase64": "<BASE64_ENCODED_IMAGE_DATA>"
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `mimeType` | string | Yes for a valid upload | MIME type supplied to the photo decoder, for example `image/jpeg` or `image/png`. The decoder validates the accepted image format. |
| `contentBase64` | string | Yes | Base64-encoded image data. The encoded input is size-checked against the 2 MB photo limit before decoding. |

**Successful response**

Returns JSON containing `success: true` and the formatted updated user object:

```json
{
  "success": true,
  "user": {
    "id": 12,
    "avatar": "/api/avatar/photo/12?v=<CACHE_BUSTER>"
  }
}
```

The user object may contain additional fields returned by the backend's user formatter. The example above is abbreviated and should not be treated as the complete response schema.

**Possible errors**

| Status | Meaning |
|---|---|
| `400 Bad Request` | The photo payload or image format failed validation. The response includes an error message from the decoder. |
| `401 Unauthorized` | The request is missing a valid JWT. |
| `413 Payload Too Large` | The encoded photo exceeds the configured 2 MB limit. |
| `500 Internal Server Error` | The backend could not persist the photo. |

**Integration notes**

- Send the base64 content without assuming that the backend accepts arbitrary file URLs.
- Keep the JWT out of browser logs and analytics events.
- Refresh the displayed image after upload; the returned avatar URL includes a cache-busting query value.
- The server performs the photo write and related avatar-field updates in a database transaction.
- Do not infer that the photo endpoint is private merely because uploading requires authentication; retrieval currently has no authentication middleware.

---

# ◈ 34. OPERATIONAL REFERENCE

This section collects implementation details that affect day-to-day integration and are easy to overlook when reading individual endpoint descriptions.

## 34.1 Runtime and Backend Stack

The backend package currently declares the following primary runtime dependencies:

| Component | Implementation |
|---|---|
| Runtime | Node.js (CommonJS project) |
| HTTP framework | Express 5 |
| Authentication tokens | JSON Web Token (`jsonwebtoken`) |
| Password hashing | `bcryptjs` |
| Database | SQLite, configured for WAL operation by the backend |
| Environment loading | `dotenv` |
| Cross-origin requests | `cors` |

The API is implemented in `backend/server.js`; database access and schema initialization are handled through `backend/db.js`. The OpenAPI specification is assembled by `backend/openapi.js`.

## 34.2 Environment Configuration

The backend's `backend/.env.example` defines these variables:

| Variable | Example | Purpose |
|---|---|---|
| `PORT` | `5000` | HTTP port used by the backend. |
| `NODE_ENV` | `development` | Runtime environment label. |
| `JWT_SECRET` | `replace-with-a-long-random-secret` | Secret used to sign and verify JWTs. Replace the example value with a strong private secret. |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed frontend origin configured for CORS. |
| `WORKVERSE_DB_PATH` | `database.sqlite` | SQLite database path. |

Create a local `.env` file from `.env.example`. Never commit production secrets, real user credentials, or private database files. The pricing checkout is described by the backend package as a local demo flow and does not require payment-provider credentials.

## 34.3 Available Backend Commands

Run these commands from the `backend/` directory:

| Command | Purpose |
|---|---|
| `npm start` | Starts the backend using `server.js`. |
| `npm test` | Runs the project's aggregate test runner. |
| `npm run test:api` | Runs API-focused tests. |
| `npm run test:db` | Runs database tests. |
| `npm run test:health` | Calls the local health endpoint and checks the reported status. |
| `npm run test:live` | Runs live-data tests. |
| `npm run backup` | Runs the database backup utility. |
| `npm run backup:list` | Lists available backups through the backup utility. |
| `npm run db:seed` | Seeds optional fixtures only when `WORKVERSE_SEED_DEMO_DATA=true` is set in the shell. |
| `npm run db:seed:fresh` | Deletes transient records in the selected database before reseeding; use only with a disposable demo database. |

## 34.4 Rate Limiting

Registration, login, and password-reset request routes are mounted with the authentication rate limiter. The precise request threshold and time window are implementation configuration, not a universal API guarantee; inspect the limiter configuration in `backend/server.js` when tuning a client or deploying the service.

Clients should:

1. Avoid repeatedly submitting credentials after a failed login.
2. Display a useful message when the server responds with `429 Too Many Requests`.
3. Apply a short retry delay rather than immediately retrying in a tight loop.
4. Avoid assuming that every public endpoint shares the authentication limiter.

## 34.5 Response and Content-Type Conventions

Most API operations exchange JSON. There are intentional exceptions:

| Endpoint | Response representation |
|---|---|
| `GET /api/avatar` | SVG image (`image/svg+xml`) |
| `GET /api/avatar/photo/:userId` | Raw image bytes using the stored MIME type |
| `GET /api/finances/export` | CSV attachment (`text/csv; charset=utf-8`) |
| `GET /api/files/:id/download` | File download response as implemented by the file handler |

When consuming these routes, do not unconditionally call `response.json()`. Use the response content type or the endpoint contract to select `blob()`, `text()`, or `json()` as appropriate.

## 34.6 Audit Log Query Scope

`GET /api/audit-logs` returns records belonging to the authenticated user. Its supported query filters in the current handler are `action`, `entity_type`, and `limit`. It does not accept a `user_id` query filter; the user scope is derived from the JWT.

## 34.7 Financial Export Scope

`GET /api/finances/export` exports wallet transactions for the authenticated user and payment rows where that user is the client or recipient. The result is a CSV download, not a JSON array. Treat it as confidential financial information.

## 34.8 Source-of-Truth and Versioning Guidance

This document describes the implementation present in this repository snapshot. It is not a promise of backward compatibility or a substitute for validating the running service. Before releasing a frontend or third-party integration:

- Compare endpoint behavior with `backend/server.js`.
- Inspect the generated OpenAPI document at `/openapi.json`.
- Confirm authentication and role requirements with the actual route middleware.
- Verify non-JSON responses using their response headers.
- Re-run the API and database test commands after backend changes.

No explicit API version prefix is present in the routes listed here. Treat route changes as potentially breaking unless the project introduces a formal versioning policy.

---

<div align="center">

**WORKVERSE · API HANDBOOK**  
<sub>Updated against the repository implementation · December 2026</sub>

</div>


---

# ◈ 35. EXPANDED ROUTE ACCESS & INTEGRATION REFERENCE

This section supplements the endpoint-by-endpoint documentation above with a consolidated view of the Express routes registered by the current backend. It is intended to help frontend developers identify the correct HTTP method, route, and authentication requirement before integrating a feature.

> **Implementation basis:** The access labels below are derived from the middleware attached to route declarations in `backend/server.js`. A route marked “JWT required” expects the Bearer token to be accepted by the authentication middleware. A role label indicates an additional role check. A route marked “Public · optional JWT” can be called without a token, but may use authenticated context when a valid token is supplied.

## 35.1 Complete Registered Route Matrix

| Method | Endpoint | Access |
|---|---|---|
| `GET` | `/` | Public |
| `GET` | `/api` | Public |
| `GET` | `/api/health` | Public |
| `GET` | `/api/system/metrics` | Public |
| `GET` | `/api/stats` | Public |
| `GET` | `/api/avatar` | Public |
| `GET` | `/api/avatar/photo/:userId` | Public |
| `PUT` | `/api/auth/avatar` | JWT required |
| `POST` | `/api/auth/register` | Public · rate-limited |
| `POST` | `/api/auth/login` | Public · rate-limited |
| `GET` | `/api/auth/me` | JWT required |
| `PATCH` | `/api/auth/profile` | JWT required |
| `POST` | `/api/auth/forgot-password` | Public · rate-limited |
| `GET` | `/api/settings` | JWT required |
| `PUT` | `/api/settings` | JWT required |
| `GET` | `/api/talents` | Public |
| `GET` | `/api/talents/:id` | Public |
| `GET` | `/api/projects` | Public · optional JWT |
| `GET` | `/api/projects/:id` | Public |
| `POST` | `/api/projects` | JWT required · client role |
| `PATCH` | `/api/projects/:id` | JWT required |
| `DELETE` | `/api/projects/:id` | JWT required |
| `GET` | `/api/kanban` | JWT required |
| `POST` | `/api/kanban` | JWT required |
| `PATCH` | `/api/kanban/:id/column` | JWT required |
| `DELETE` | `/api/kanban/:id` | JWT required |
| `GET` | `/api/contracts` | JWT required |
| `POST` | `/api/contracts` | JWT required · client role |
| `GET` | `/api/contracts/:id` | JWT required |
| `PATCH` | `/api/contracts/:id` | JWT required |
| `GET` | `/api/proposals` | JWT required |
| `POST` | `/api/proposals` | JWT required · freelancer role |
| `PATCH` | `/api/proposals/:id/status` | JWT required |
| `POST` | `/api/time/log` | JWT required · freelancer role |
| `GET` | `/api/time/logs` | JWT required |
| `GET` | `/api/wallet` | JWT required |
| `POST` | `/api/wallet/withdraw` | JWT required |
| `GET` | `/api/messages` | JWT required |
| `POST` | `/api/messages` | JWT required |
| `GET` | `/api/files` | JWT required |
| `POST` | `/api/files` | JWT required |
| `GET` | `/api/files/:id/download` | JWT required |
| `DELETE` | `/api/files/:id` | JWT required |
| `GET` | `/api/team` | JWT required |
| `POST` | `/api/team` | JWT required · client role |
| `GET` | `/api/payments` | JWT required |
| `PATCH` | `/api/payments/:id/release` | JWT required |
| `GET` | `/api/disputes` | JWT required |
| `POST` | `/api/disputes` | JWT required |
| `GET` | `/api/pricing` | Public |
| `POST` | `/api/subscriptions` | JWT required |
| `GET` | `/api/billing/config` | Public |
| `POST` | `/api/billing/checkout` | JWT required |
| `GET` | `/api/billing/receipts` | JWT required |
| `GET` | `/api/resources` | Public |
| `GET` | `/api/bookmarks` | JWT required |
| `POST` | `/api/bookmarks/toggle` | JWT required |
| `POST` | `/api/newsletter` | Public |
| `GET` | `/api/search` | Public |
| `GET` | `/api/notifications` | JWT required |
| `PATCH` | `/api/notifications/read-all` | JWT required |
| `PATCH` | `/api/notifications/:id/read` | JWT required |
| `DELETE` | `/api/notifications/:id` | JWT required |
| `GET` | `/api/workspace/export` | JWT required |
| `GET` | `/api/finances/export` | JWT required |
| `GET` | `/api/audit-logs` | JWT required |
| `POST` | `/api/audit-logs` | JWT required |

## 35.2 Authentication and Authorization Distinction

Authentication and authorization are separate checks in Workverse.

| Mechanism | Purpose | Typical Result |
|---|---|---|
| `authenticateToken` | Verifies the Bearer JWT and establishes the current user context | Rejects missing or invalid credentials |
| `optionalAuth` | Attempts to establish user context without making authentication mandatory | Allows public access when no valid token is supplied |
| `requireRole('client')` | Restricts an operation to client accounts after authentication | Rejects users without the client role |
| `requireRole('freelancer')` | Restricts an operation to freelancer accounts after authentication | Rejects users without the freelancer role |
| `authRateLimiter` | Limits repeated authentication-related requests | May return `429 Too Many Requests` |

A route being authenticated does not automatically mean every authenticated user can modify every record. Resource ownership and participant checks are also applied in relevant handlers. For example, project, contract, payment, and file operations may perform additional checks against the current user's ID.

## 35.3 Recommended Request Sequence

For a typical signed-in workflow, the frontend should follow this sequence:

1. Submit credentials to `POST /api/auth/login`.
2. Read the token from the successful login response.
3. Attach the token to subsequent protected requests using the `Authorization` header.
4. Call `GET /api/auth/me` when the application needs to restore the signed-in user's account context.
5. Load the relevant feature data, such as projects, proposals, contracts, messages, or notifications.
6. Refresh the affected view after a successful create, update, or delete operation.
7. Clear the locally stored session and return to the login flow when the server reports an authentication failure.

**Standard authenticated request header**

```http
Authorization: Bearer YOUR_JWT_TOKEN
Accept: application/json
Content-Type: application/json
```

For requests without a JSON body, `Content-Type` is generally unnecessary. For file downloads and CSV exports, handle the response as a downloadable/blob response rather than assuming it is JSON.

---

# ◈ 36. EXPANDED MODULE-BY-MODULE API GUIDE

This section explains how the endpoint groups fit together in a normal Workverse workflow. It supplements the request examples in Sections 16–27; it does not replace the route handlers as the final authority for accepted fields.

## 36.1 Authentication & Account Lifecycle

The account workflow is centered on registration, login, session restoration, profile updates, settings, and profile-photo management.

| Operation | Endpoint | Purpose |
|---|---|---|
| Register | `POST /api/auth/register` | Creates a client or freelancer account |
| Login | `POST /api/auth/login` | Validates credentials and issues a JWT |
| Restore session | `GET /api/auth/me` | Retrieves the current authenticated account |
| Update profile | `PATCH /api/auth/profile` | Updates supported profile fields |
| Request password reset | `POST /api/auth/forgot-password` | Initiates the password-reset workflow |
| Read settings | `GET /api/settings` | Retrieves the authenticated user's settings |
| Update settings | `PUT /api/settings` | Updates the authenticated user's settings |
| Generated avatar | `GET /api/avatar` | Returns generated SVG avatar artwork |
| Read profile photo | `GET /api/avatar/photo/:userId` | Retrieves a user's stored profile photo |
| Upload profile photo | `PUT /api/auth/avatar` | Uploads or replaces the authenticated user's photo |

**Integration notes**

- Normalize and validate user input on the client for usability, but rely on backend validation for enforcement.
- Do not send passwords in query parameters.
- Do not expose JWTs in URLs, logs, analytics events, or public client-side error messages.
- The profile-photo upload route is authenticated and validates image content and size. The backend utility accepts JPEG, PNG, and WebP images and enforces a 2 MB maximum.
- The password-reset endpoint's existence does not, by itself, establish that an external email delivery provider is configured. Confirm the actual handler response and environment before describing it as an email-delivery integration.

## 36.2 Talent Discovery & Project Marketplace

Talent and project discovery provide the marketplace's public browsing layer, while write operations are protected.

| Feature | Endpoint | Integration purpose |
|---|---|---|
| Browse talent | `GET /api/talents` | Populate the talent directory |
| Talent details | `GET /api/talents/:id` | Display an individual professional profile |
| Browse projects | `GET /api/projects` | Populate project listings |
| Project details | `GET /api/projects/:id` | Display a selected project |
| Create project | `POST /api/projects` | Publish a project as an authorized client |
| Update project | `PATCH /api/projects/:id` | Modify a project subject to authorization checks |
| Delete project | `DELETE /api/projects/:id` | Remove an authorized project |

**Typical frontend flow**

1. Load the public talent and project directories.
2. Open the selected talent or project detail route.
3. Restore the authenticated session when the user attempts a protected action.
4. Submit a create or update request with a JSON body.
5. Display the server result and refresh the relevant listing or detail view.

Do not assume that a project is editable merely because the user is signed in. The backend performs authorization checks, and the client should display actions according to the user's role and ownership.

## 36.3 Proposals, Contracts & Hiring

The proposal and contract modules support the hiring lifecycle.

| Stage | Endpoint | Purpose |
|---|---|---|
| View proposals | `GET /api/proposals` | Retrieve proposals available to the authenticated user |
| Submit proposal | `POST /api/proposals` | Submit a freelancer proposal |
| Update proposal status | `PATCH /api/proposals/:id/status` | Change a proposal's review status |
| List contracts | `GET /api/contracts` | Retrieve contracts available to the user |
| Create contract | `POST /api/contracts` | Create a contract through the client workflow |
| Contract details | `GET /api/contracts/:id` | Retrieve a single contract and related information |
| Update contract | `PATCH /api/contracts/:id` | Update supported contract progress or delivery fields |

A proposal submission is a freelancer-side operation. Contract creation is a client-side operation. Contract detail and update handlers also apply participant/ownership checks. The frontend should therefore treat the server response as authoritative rather than relying only on hidden or disabled UI controls.

## 36.4 Delivery, Time Logs & Collaboration

| Feature | Endpoint | Purpose |
|---|---|---|
| Read Kanban cards | `GET /api/kanban` | Load the authenticated workspace's task board |
| Create card | `POST /api/kanban` | Add a delivery task |
| Move card | `PATCH /api/kanban/:id/column` | Change a card's workflow column |
| Delete card | `DELETE /api/kanban/:id` | Remove a task card |
| Create time log | `POST /api/time/log` | Record a work session |
| Read time logs | `GET /api/time/logs` | Retrieve time-tracking entries |
| Read messages | `GET /api/messages` | Load collaboration messages |
| Send message | `POST /api/messages` | Create a message |
| Read team | `GET /api/team` | Retrieve team information |
| Add team member | `POST /api/team` | Add a team member through the client workflow |
| List files | `GET /api/files` | Retrieve accessible file metadata |
| Upload file | `POST /api/files` | Submit a file to the backend |
| Download file | `GET /api/files/:id/download` | Download an accessible file |
| Delete file | `DELETE /api/files/:id` | Delete an accessible file |

For file downloads, use the response headers supplied by the backend to determine the filename and content type. Do not parse a binary download as JSON. For uploads, follow the body format accepted by the actual file route; do not assume that every file endpoint accepts the same multipart or Base64 representation without checking its handler.

## 36.5 Wallet, Payments & Billing

The finance-related endpoints represent application records and demonstration workflows.

| Feature | Endpoint | Purpose |
|---|---|---|
| Wallet summary | `GET /api/wallet` | Retrieve wallet-related information |
| Withdrawal request | `POST /api/wallet/withdraw` | Create a withdrawal request record |
| Payment records | `GET /api/payments` | Retrieve payment/escrow records |
| Release payment | `PATCH /api/payments/:id/release` | Update a supported payment release state |
| List disputes | `GET /api/disputes` | Retrieve dispute records |
| Create dispute | `POST /api/disputes` | Create a dispute record |
| Pricing catalog | `GET /api/pricing` | Retrieve available pricing tiers |
| Create subscription | `POST /api/subscriptions` | Create a subscription record |
| Billing configuration | `GET /api/billing/config` | Retrieve billing configuration |
| Demo checkout | `POST /api/billing/checkout` | Run the application's demonstration checkout flow |
| Billing receipts | `GET /api/billing/receipts` | Retrieve receipt records |
| Financial CSV export | `GET /api/finances/export` | Export scoped wallet/payment records |

> **Important financial limitation:** Workverse is a local-first demonstration application. Billing, checkout, wallet, withdrawal, and escrow-related features operate on application records and simulated states. The repository README explicitly states that the project does not process real payments, hold actual funds, or execute real payouts. Do not integrate these endpoints as a production payment processor or represent a demo checkout as a completed real-world financial transaction.

## 36.6 Notifications, Search & Platform Content

| Feature | Endpoint | Purpose |
|---|---|---|
| Search | `GET /api/search` | Search supported platform content |
| List notifications | `GET /api/notifications` | Retrieve notifications for the authenticated user |
| Mark all read | `PATCH /api/notifications/read-all` | Mark the user's notifications as read |
| Mark one read | `PATCH /api/notifications/:id/read` | Mark a selected notification as read |
| Delete notification | `DELETE /api/notifications/:id` | Delete an accessible notification |
| Read resources | `GET /api/resources` | Retrieve knowledge resources |
| List bookmarks | `GET /api/bookmarks` | Retrieve the authenticated user's bookmarks |
| Toggle bookmark | `POST /api/bookmarks/toggle` | Add or remove a bookmark |
| Newsletter signup | `POST /api/newsletter` | Submit a newsletter signup |
| Workspace export | `GET /api/workspace/export` | Export the authenticated workspace data |
| Read audit logs | `GET /api/audit-logs` | Retrieve authorized audit records |
| Create audit event | `POST /api/audit-logs` | Submit an audit event through the authenticated route |

---

# ◈ 37. API DISCOVERY, OPENAPI & LIVE DOCUMENTATION

## 37.1 Documentation Routes

The backend registers the following documentation and specification routes:

| Endpoint | Purpose |
|---|---|
| `GET /docs` | Serves the interactive API documentation interface |
| `GET /docs/` | Alternate documentation path |
| `GET /api/docs` | Documentation interface alias |
| `GET /api-docs` | Documentation interface alias |
| `GET /swagger` | Documentation interface alias |
| `GET /openapi.json` | Returns the OpenAPI specification |
| `GET /api/openapi.json` | Alternate OpenAPI specification path |

The documentation UI is useful for exploring operations and trying requests against a running local backend. The OpenAPI JSON document can be consumed by compatible API clients and documentation tools.

## 37.2 Recommended Documentation Workflow

1. Start the backend using the repository's documented backend command.
2. Confirm that `GET /api/health` returns a healthy result.
3. Open `/docs` in a browser.
4. Inspect the endpoint's method, path, parameters, and request-body schema.
5. Authenticate when testing protected endpoints.
6. Execute a request with representative test data.
7. Compare the actual response with the expected behavior documented in this file.

## 37.3 Specification as the Integration Contract

The OpenAPI specification is generated/served by the backend's OpenAPI implementation. When an endpoint's detailed schema differs from an older example in this Markdown file, inspect the live specification and the corresponding route handler before integrating.

---

# ◈ 38. TESTING & OPERATIONAL COMMAND REFERENCE

The backend package defines the following npm scripts:

| Command | Purpose |
|---|---|
| `npm start` | Starts the backend server |
| `npm test` | Runs the backend test runner |
| `npm run test:api` | Runs API-focused tests |
| `npm run test:db` | Runs database tests |
| `npm run test:health` | Checks the local health endpoint |
| `npm run test:live` | Runs live-data checks |
| `npm run backup` | Runs the database backup utility |
| `npm run backup:list` | Lists available backups |
| `npm run db:seed` | Runs the database seed utility |
| `npm run db:seed:fresh` | Runs the fresh seed workflow |

Run these commands from the `backend` directory, where the backend `package.json` is located.

### Suggested verification order

```bash
npm install
npm start
```

In another terminal, from the `backend` directory:

```bash
npm run test:health
npm run test:db
npm run test:api
npm test
```

The health command expects the local backend to be available at the URL configured in the script (the repository script uses `http://localhost:5000`). A passing test command should be confirmed from its actual terminal output; the existence of a script is not proof that every test currently passes.

---

# ◈ 39. DATA HANDLING & INTEGRATION BEST PRACTICES

## 39.1 Validate Inputs

- Send JSON with the correct `Content-Type` header when the route expects a JSON body.
- Use the exact field names expected by the route handler.
- Validate required fields in the frontend to provide immediate feedback.
- Treat backend validation as authoritative.
- Use URL path parameters for resource identifiers and query parameters for supported filters.

## 39.2 Handle Responses Consistently

A frontend API client should check the HTTP status before assuming a request succeeded.

```javascript
async function apiRequest(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.headers || {})
    }
  });

  const contentType = response.headers.get("content-type") || "";

  if (!response.ok) {
    const errorBody = contentType.includes("application/json")
      ? await response.json()
      : await response.text();

    throw new Error(
      typeof errorBody === "string"
        ? errorBody
        : errorBody.message || `Request failed: ${response.status}`
    );
  }

  if (response.status === 204) {
    return null;
  }

  if (contentType.includes("application/json")) {
    return response.json();
  }

  return response;
}
```

This is an illustrative integration helper. Adapt it for authenticated requests, binary downloads, and the actual error structures returned by each route.

## 39.3 Protect Sensitive Data

- Never return or log plaintext passwords.
- Never commit `.env` files or production secrets.
- Keep JWT signing secrets private and use strong production values.
- Avoid storing sensitive user or financial data in browser logs.
- Restrict access to exports, files, contracts, and financial records.
- Use HTTPS when deploying outside a local development environment.

## 39.4 Treat Demonstration Data Carefully

The repository contains seeded/demo-oriented data and simulated finance workflows. Do not assume that example names, IDs, balances, project records, or payment states will exist in another database instance. Use the actual IDs and values returned by the running API.

---

# ◈ 40. IMPLEMENTATION-VERIFIED NOTES & DOCUMENTATION LIMITATIONS

The following notes distinguish what is visible in the repository from behavior that should be checked in a running deployment.

| Area | Repository evidence | Integration guidance |
|---|---|---|
| Backend framework | Express 5 on Node.js | Use HTTP/JSON conventions supported by the route handlers |
| Database | SQLite with WAL-oriented persistence described in the project | Treat the active database file as the source of persisted records |
| Authentication | JWT middleware and bcrypt-based password handling are present | Use Bearer authentication for protected routes |
| Roles | Client and freelancer role checks are attached to selected routes | Match UI actions to role and ownership checks |
| API specification | OpenAPI JSON and documentation routes are registered | Inspect the live schema for exact field definitions |
| Profile photos | JPEG, PNG, and WebP validation; 2 MB limit in avatar utility | Enforce the same restrictions in the frontend |
| Financial workflows | Demo/simulated behavior stated in repository README | Do not treat as real payment or escrow processing |
| Tests | Backend test scripts are defined in `package.json` | Run them and inspect output before claiming test success |

### Documentation limitations

- This guide documents the current repository snapshot, not every possible future deployment configuration.
- Route access labels are based on middleware visible in `backend/server.js`; additional ownership and participant checks may occur inside route handlers.
- Request and response examples are illustrative unless explicitly described as handler-validated fields.
- A route's presence does not guarantee that an external integration, such as email delivery or a real payment gateway, is configured.
- Database contents, seeded IDs, and generated values can differ between environments.
- For exact field-level schemas, use the live OpenAPI document and the corresponding handler in `backend/server.js`.

---

# ◈ 42. PRODUCTIVITY SUITE

All endpoints below are under `/api/productivity` and require a valid Bearer JWT unless the normal authentication middleware rejects the request first. Workspace records are limited to projects the authenticated user owns or participates in. A client can manage budgets and reviews for their own projects; freelancer time entries are private to the freelancer.

## Workspace and deadlines

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/workspace` | Authenticated | Load visible projects, tasks, contracts, reviews, budgets, and (for freelancers) open opportunities |
| `GET` | `/calendar` | Authenticated | List visible project, task, and open reminder deadlines; optional `projectId`, `from`, and `to` query filters |
| `GET` | `/reminders` | Authenticated | List the current user's reminders |
| `POST` | `/reminders` | Authenticated | Create a reminder with `title`, ISO `dueAt`, and optional accessible `projectId` or `taskId` |
| `PATCH` | `/reminders/:id` | Owner only | Set reminder `status` to `open`, `completed`, or `dismissed` |
| `PATCH` | `/tasks/:id/deadline` | Task owner/project participant | Set `dueAt` to an ISO date/time, or `null` to clear it |

Example reminder:

```json
{
  "title": "Send the milestone update",
  "dueAt": "2026-12-20T09:00:00.000Z",
  "projectId": "project-id"
}
```

The calendar returns event objects with `id`, `type`, `title`, `projectId`, `dueAt`, and `status` where available. Overdue state is derived from the due date by the client.

## Freelancer time tracker

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/time` | Freelancer | Private time entries, active timer, today's/last-seven-days totals, and totals by project |
| `POST` | `/time/start` | Freelancer | Start one timer using `projectId` or `contractId` |
| `PATCH` | `/time/:id/pause` | Entry owner | Pause a running timer |
| `PATCH` | `/time/:id/resume` | Entry owner | Resume a paused timer |
| `PATCH` | `/time/:id/stop` | Entry owner | Stop and save a timer |

Only one unclosed timer (running or paused) is allowed per user. Time entries are private and are not exposed to clients through the workspace endpoint.

## Ratings and feedback

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/feedback?freelancerId=:id` | Authenticated | Read reviews for a freelancer |
| `GET` | `/feedback` | Authenticated | Read reviews authored by or received by the current user |
| `POST` | `/feedback` | Client project owner | Review a completed project with `projectId`, integer `rating` (1–5), and `feedback` (3–2,000 characters) |

The project must be completed and have a linked freelancer contract. The database enforces one review per project; repeat submissions return `409 Conflict`. Saved review ratings update the freelancer's talent profile rating.

## Project budgets and ledger records

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/budgets/:projectId` | Project participant | Read budget, total recorded payments/expenses, remaining balance, and transaction history |
| `PUT` | `/budgets/:projectId` | Owning client | Set `amount` (0–10,000,000; at most two decimal places) |
| `POST` | `/budgets/:projectId/transactions` | Owning client | Record `type` (`payment` or `expense`), positive `amount`, and `description` (up to 240 characters) |

These payment entries are records only. They do not initiate a payment, escrow release, or transfer. Clients can write financial records; a project participant can read the project's budget summary and ledger.

## Template-assisted proposal drafts

`POST /proposal-draft` is available to freelancers. Provide an open `projectId` and optional `timeline` and `pricing` strings (each up to 100 characters). The response contains `source: "template"`, an editable `draft` with introduction, understanding, approach, timeline, and pricing sections, and improvement `suggestions`. Generation uses the project description and freelancer profile locally; it does not call a paid or external AI API.

The frontend edits and copies this draft but does not save it as a submitted proposal. Submit a proposal through the existing proposals endpoint after reviewing it.

## Productivity data tables

Startup migrations add `kanban_tasks.due_at` and create `productivity_reminders`, `productivity_time_entries`, `project_budgets`, `project_transactions`, and `project_reviews`. Migrations are additive; existing project/task data is retained.

---

# ◈ 43. FINAL INTEGRATION CHECKLIST

Before connecting a frontend feature to the backend, verify the following:

- [ ] Backend starts successfully.
- [ ] `GET /api/health` reports a healthy server/database.
- [ ] The endpoint exists in the current backend route registration.
- [ ] The HTTP method and path match the route.
- [ ] Authentication requirements have been checked.
- [ ] Required role and ownership rules have been checked.
- [ ] Request fields match the route handler/OpenAPI schema.
- [ ] Success and error responses are handled.
- [ ] File and CSV responses are handled as non-JSON where appropriate.
- [ ] Sensitive values are not exposed in logs or URLs.
- [ ] The workflow has been tested with valid and invalid inputs.
- [ ] Financial demonstration workflows are not represented as real payment processing.

---

<div align="center">

**❄️ WORKVERSE — API DOCUMENTATION**

*Discover. Collaborate. Deliver.*

**End of Developer Reference**

</div>
