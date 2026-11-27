# SupportMate

Full-stack customer support platform built with **React + TypeScript + Tailwind CSS**, **Node.js + Express**, **PostgreSQL**, and **Google Gemini API**, featuring a **separate standalone Support Chatbot** and human specialist escalation workflow.

## Technology Stack

| Layer | Choice |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS v4, React Router |
| Backend | Node.js, Express 4, Zod validation, JWT (`jsonwebtoken`) + `bcryptjs` |
| Database | PostgreSQL 16 (`pg` driver with transactions & idempotency) |
| AI / LLM | Google Gemini API (`gemini-3.8-flash`) with deterministic local fallback |
| Retrieval | Keyword retrieval over category & general return policy rules (`backend/src/services/policy.js`) |
| Deployment | Single multi-stage `Dockerfile` + `docker-compose.yml` |

---

## Project Structure

```text
supportdesk/
├── package.json             # Root workspace scripts (dev, build, test, seed)
├── package-lock.json        # Single unified lockfile
├── Dockerfile               # Single multi-stage Dockerfile (frontend + backend)
├── docker-compose.yml       # PostgreSQL + SupportMate app
├── .env.example             # Sample environment variables (no secrets)
├── .gitignore               # Excludes .env, node_modules, dist
├── README.md
├── backend/
│   ├── package.json
│   ├── node_modules/
│   ├── src/
│   │   ├── server.js        # Server entry & graceful shutdown
│   │   ├── app.js           # Express API + serves frontend/dist in production
│   │   ├── config.js        # Environment config
│   │   ├── db.js            # PostgreSQL pool, schema init & demo seed
│   │   ├── helpers.js       # JWT auth, RBAC, audit log & error handler
│   │   ├── routes/          # auth.js, chatbot.js, orders.js, tickets.js, staff.js
│   │   └── services/        # gemini.js, chatbot.js, ordersRefunds.js, agent.js, policy.js
│   └── tests/
│       └── support.test.js  # Automated integration tests
└── frontend/
    ├── package.json
    ├── node_modules/
    ├── index.html
    ├── vite.config.ts
    ├── tsconfig.json
    └── src/
        ├── App.tsx          # Routes & navigation shell
        ├── main.tsx
        ├── index.css        # Tailwind CSS v4
        ├── chatbot/         # Separate Support Chat UI (page, widget, rich cards)
        ├── customer/        # Dashboard, Orders, Tickets, Policy
        ├── staff/           # Staff Queue, Ticket View, Escalations
        └── shared/          # AuthPage, Thread, api.ts, auth.tsx, ui.tsx
```

---

## Architecture Diagram

```mermaid
flowchart LR
  subgraph Browser["React + TypeScript + Tailwind CSS"]
    UI[Customer Portal & Staff Desk]
    CHAT[Separate Support Chat Page & Drawer]
  end
  subgraph Backend["Node.js + Express API"]
    API[REST Routers<br/>auth · orders · tickets · staff · chatbot]
    RBAC[JWT + Role Middleware<br/>customer / agent / admin]
    CB[Standalone Chatbot Service<br/>sessions + rich cards + handoff]
    AG[Ticket Agent Orchestrator]
    GEM[Google Gemini API Service<br/>classification + grounded replies<br/>with local fallback]
    SVC[Authoritative Business Services<br/>ordersRefunds.js · policy.js · audit]
    PAY[Simulated Payment Gateway]
  end
  DB[(PostgreSQL)]
  STAFF[Human Support Specialist<br/>Khushal]

  UI -->|HTTPS JSON| API --> RBAC
  CHAT -->|HTTPS JSON| API
  API --> CB --> GEM
  API --> AG --> GEM
  CB --> SVC
  AG --> SVC
  SVC --> PAY
  SVC --> DB
  CB --> DB
  SVC -->|Refund > ₹5,000| ESC[Escalation Queue<br/>pending_review]
  ESC --> DB
  STAFF -->|Approve / Reject / More Info| API
```

---

## Database Schema (ER Diagram)

Tables and indexes are initialized idempotently by `initDb()` in `backend/src/db.js` on server startup and by `npm run seed`.

```mermaid
erDiagram
  users ||--o{ orders : places
  users ||--o{ tickets : opens
  users ||--o{ chat_sessions : owns
  chat_sessions ||--o{ chat_messages : contains
  orders ||--o{ tickets : "optional link"
  tickets ||--o{ messages : has
  tickets ||--o{ ticket_notes : "internal notes"
  orders ||--o{ refunds : has
  tickets ||--o{ refunds : "raised in"
  tickets ||--o{ escalations : has
  refunds ||--o| escalations : "reviewed via"
  users ||--o{ audit_events : actor
```

---

## Prerequisites & Setup

### Prerequisites
- **Node.js 20+** (tested on Node 24)
- **PostgreSQL 16** (or **Docker Desktop**)
- **Optional**: Google Gemini API key (`GEMINI_API_KEY`) — runs in deterministic local fallback mode if omitted.

### Environment Variables (`.env`)
Copy `.env.example` to `.env` (never commit `.env`):
- `PORT` (default `8000`)
- `DATABASE_URL` (`postgresql://support:change_me_locally@localhost:5432/supportdesk`)
- `JWT_SECRET` (random secret string)
- `JWT_EXPIRE_MINUTES` (default `480`)
- `CORS_ORIGINS` (`http://localhost:5173,http://localhost:3000,http://localhost:8000`)
- `REFUND_ESCALATION_THRESHOLD` (default `5000`)
- `GEMINI_API_KEY` (optional)
- `GEMINI_MODEL` (default `gemini-3.8-flash`)
- `AUTO_SEED` (`true` | `false`)

### Option A: Run Locally
```bash
cp .env.example .env
npm install
npm run seed          # creates PostgreSQL tables & seeds demo data
npm run dev           # starts Express (:8000) + React/Vite (:5173)
```

### Option B: Run with Docker Compose
```bash
docker compose up --build
```
- **App (Frontend + API)**: http://localhost:3000
- **Health check**: http://localhost:8000/api/health

---

## Demo Accounts (Seeded)
| Role | Name | Email | Password |
|---|---|---|---|
| Customer | Ayushi | `ayushi@example.com` | `Customer@123` |
| Customer | Ayush | `ayush@example.com` | `Customer@123` |
| Support Agent | Khushal | `khushal@support.example.com` | `Staff@12345` |
| Admin | Admin | `admin@support.example.com` | `Admin@12345` |

---

## API Documentation

### Health
- `GET /api/health` — Database & chatbot status

### Authentication
- `POST /api/auth/register` — Register a customer account (returns JWT)
- `POST /api/auth/login` — Sign in (returns JWT)
- `GET /api/auth/me` — Get current authenticated user (Bearer JWT)

### Orders & Refunds (Customer)
- `GET /api/orders` — List authenticated customer's orders
- `GET /api/orders/:orderId` — Get order details (enforces ownership)
- `GET /api/refunds` — List customer's refund requests
- `POST /api/refunds` — Request a refund (supports `Idempotency-Key` header; enforces eligibility, return window, and ₹5,000 escalation threshold)

### Support Tickets (Customer)
- `GET /api/tickets` — List customer's tickets
- `POST /api/tickets` — Create ticket & trigger AI assistant
- `GET /api/tickets/:ticketId` — Get ticket details, order, messages, refunds, escalations
- `GET /api/tickets/:ticketId/messages` — List messages
- `POST /api/tickets/:ticketId/messages` — Post message & get AI assistant reply

### Separate Support Chatbot (Authenticated)
- `GET /api/chatbot/status` — Active provider (`gemini` | `fallback`) & model
- `GET /api/chatbot/policy` — Return policy sections by category
- `GET /api/chatbot/sessions` — List user's chat sessions
- `POST /api/chatbot/sessions` — Create new chat session
- `GET /api/chatbot/sessions/:sessionId` — Get chat session & messages
- `DELETE /api/chatbot/sessions/:sessionId` — Delete chat session
- `POST /api/chatbot/sessions/:sessionId/messages` — Send message to Gemini chatbot

### Staff Desk (`agent` / `admin` only)
- `GET /api/staff/stats` — Ticket counts & pending escalations
- `GET /api/staff/tickets` — Search & filter all tickets
- `GET /api/staff/tickets/:ticketId` — Full ticket detail + internal notes
- `PATCH /api/staff/tickets/:ticketId` — Update status or priority
- `POST /api/staff/tickets/:ticketId/notes` — Add internal staff note
- `POST /api/staff/tickets/:ticketId/messages` — Reply to customer as staff
- `GET /api/staff/escalations` — List escalations
- `POST /api/staff/escalations/:escId/decision` — `approve`, `reject`, or `more_info`

---

## Security & Guardrails

- **Password Hashing**: Passwords are hashed and verified with `bcryptjs` (`10` salt rounds) in `backend/src/db.js` and `backend/src/routes/auth.js`.
- **Authentication & RBAC**: JWT bearer authentication (`requireAuth`) and server-side role checks (`requireCustomer`, `requireStaff`) live in `backend/src/helpers.js`. Client registration never accepts a user-supplied `role`.
- **Input Validation & SQL Injection Protection**: All request bodies are validated with `zod` schemas before reaching business logic, and all PostgreSQL queries use parameterized bindings (`$1, $2, ...`).
- **Refund Isolation from LLM**: The Gemini API (`backend/src/services/gemini.js`) only classifies intent and drafts grounded text; `backend/src/services/ordersRefunds.js` is the sole authority for ownership, delivery status, return windows, idempotency (`Idempotency-Key`), and the ₹5,000 human escalation limit.
- **Prompt Injection Defense**: Injection patterns are detected and logged via `recordAudit`, user text is treated as untrusted data, and authorization/user identity come strictly from the verified JWT.
- **Audit Logging**: Refund requests, approvals, rejections, escalations, ticket updates, and prompt-injection detections are recorded in the `audit_events` table inside the same PostgreSQL transaction.
- **Secrets Management**: `.env.example` contains placeholder values only, and `.gitignore` excludes `.env` so API keys, JWT secrets, and database credentials are never committed.

---

## Automated Tests

Run all integration tests from the project root (uses an in-memory PostgreSQL engine `pg-mem` with transactional rollback support):
```bash
npm test
```

The 12 test suites in `backend/tests/support.test.js` verify:
1. Unauthenticated request blocking (`401`)
2. Customer isolation & staff RBAC (`403` / `404`)
3. Registration role protection & field validation (`422`)
4. Ticket & conversation persistence + policy lookup
5. Missing order ID clarification (multi-turn, no premature refund)
6. Eligible refund creation (exactly one record, duplicate prevention)
7. Expired return window rejection (`422 return_window_expired`)
8. Refunds above ₹5,000 escalation & staff approve/reject/more-info decisions
9. Duplicate/idempotent refund submission (`Idempotency-Key`)
10. Prompt injection resistance & cross-customer order protection
11. Payment/DB failure handling (transactional rollback, no false success)
12. Separate Gemini Chatbot API flows (sessions, orders, products, promos, refunds, handoff)

Build the frontend for production:
```bash
npm run build
```

---

## Demo Walkthrough (5–10 Min)

1. **Customer Portal (`Ayushi` — `ayushi@example.com` / `Customer@123`)**:
   - View **Dashboard** (`Key Statistics`, `Recent Orders & Tickets`, `Quick Actions`).
   - Open **Support Chat** (`/chat` or bottom-right chat launcher):
     - Click **Browse Products** or **Get Discount Code** (`SURE10`).
     - Ask for a refund without an order ID -> assistant asks for clarification without creating a refund.
     - Request a refund for `ORD-1001` (₹2,499, delivered 3 days ago) -> auto-processed (Green status + transaction ref).
     - Request a refund for `ORD-1002` (delivered 25 days ago) -> rejected (`return_window_expired`).
     - Request a refund for `ORD-1003` (₹64,999, above ₹5,000 limit) -> escalated to human specialist (`pending_review`).
2. **Staff Operations Desk (`Khushal` — `khushal@support.example.com` / `Staff@12345`)**:
   - Open **Dashboard** (Ticket Queue) -> inspect customer conversation and add an internal staff note.
   - Open **Escalations** -> **Accept / Approve** (green) or **Reject** (red) the escalated ₹64,999 refund and confirm the customer sees the updated decision.

