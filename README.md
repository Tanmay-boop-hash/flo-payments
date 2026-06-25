# flo — Payment System

A full-stack payment system built to understand how real payment infrastructure works under the hood — not a UI clone, but an implementation of the actual backend concepts that power systems like PhonePe and Paytm.

---

## Live demo

**Frontend:** [flo-payments.vercel.app](https://flo-payments.vercel.app)  
**Backend:** Deployed on Render with Neon PostgreSQL (serverless database)

---

## What makes this different from a tutorial project

Most payment app tutorials focus on the frontend and treat the backend as a black box. This project inverts that — the interesting engineering is entirely in the backend:

- **Atomic wallet transfers** using PostgreSQL transactions with row-level locking (`SELECT FOR UPDATE`), so concurrent transfers from the same wallet can never produce a negative balance
- **Double-entry ledger** — every transfer creates two ledger entries (debit + credit) that always sum to zero, mirroring how real financial systems maintain auditability
- **State machine-enforced transaction flow** — transitions are validated in code, so a transaction can never jump from `INITIATED` to `REVERSED` without passing through `SUCCESS`
- **Async bank settlement via webhooks** — transfers don't settle synchronously; the mock bank server processes the request and fires a webhook back, which triggers the actual balance update
- **HMAC-SHA256 webhook signature verification** — the webhook handler verifies every callback is genuinely from the bank before touching any balances
- **Idempotency middleware** — duplicate transfer requests (network retries, double-taps) are detected and short-circuited before any DB writes happen
- **Ledger integrity check** — a `/ledger-check` endpoint verifies the sum of all ledger entries equals zero at any point in time

---

## Transaction lifecycle

```
POST /transfer
  │
  ├─ Validate request + check idempotency key
  ├─ Create transaction record → INITIATED
  ├─ Fire debit request to mock bank → PENDING
  └─ Return 202 Accepted immediately

          [~2 seconds later]

POST /webhooks/bank  ← mock bank calls this
  │
  ├─ Verify HMAC-SHA256 signature
  ├─ Check current transaction state (ignore duplicates)
  ├─ BEGIN transaction
  │   ├─ Lock both wallet rows (SELECT FOR UPDATE)
  │   ├─ Debit sender, credit receiver
  │   ├─ Write ledger entries
  │   └─ Update status → SUCCESS or FAILED
  └─ COMMIT
```

---

## Transaction states

```
INITIATED → PENDING → PROCESSING → SUCCESS
                              ↘ FAILED
                  ↘ FAILED
SUCCESS → REVERSED
```

Invalid transitions throw at the application layer before any DB write is attempted.

---

## Stack

| Layer | Technology | Why |
|---|---|---|
| Backend | Node.js + Express | Lightweight, explicit — no ORM abstraction hiding the SQL |
| Database | PostgreSQL (Neon) | ACID transactions, row locking, check constraints |
| Frontend | React + Vite | SPA with no SSR needed — rendering strategy matches the use case |
| Auth | JWT + bcrypt | Stateless auth, industry standard |
| Mock Bank | Express (separate server) | Simulates async webhook flow on a different port |

Deliberately avoided ORMs (Prisma, Sequelize) — writing raw SQL made the transaction semantics explicit.

---

## Running locally

You need Node.js and PostgreSQL installed.

```bash
# Clone and install
git clone https://github.com/Tanmay-boop-hash/flo-payments.git
cd flo-payments

# Server
cd server && npm install
cp .env.example .env   # fill in your values
npm run migrate
npm run dev            # runs on port 3000

# Mock bank (separate terminal)
cd mock-bank && npm install
npm run dev            # runs on port 4000

# Client (separate terminal)
cd client && npm install
npm run dev            # runs on port 5173
```

**Environment variables (server):**
```
PORT=3000
DATABASE_URL=postgresql://localhost:5432/payment_system
JWT_SECRET=your_secret_here
MOCK_BANK_URL=http://localhost:4000
```

---

## API reference

**Auth**
```
POST /api/auth/register     { name, email, password }
POST /api/auth/login        { email, password }
```

**Wallet**
```
GET  /api/wallet/me              → balance, currency, status
GET  /api/wallet/ledger-check    → ledger integrity check
```

**Transactions**
```
POST /api/transactions/transfer  { receiver_email, amount, idempotency_key }
GET  /api/transactions/history   → all transactions for authenticated user
GET  /api/transactions/:id       → single transaction by ID
```

**Webhooks**
```
POST /api/webhooks/bank          → receives settlement callbacks from mock bank
```

---

## Key engineering decisions

* **Why `SELECT FOR UPDATE`?**
  - Application-level balance checks aren't safe under concurrency. Two simultaneous transfers can both read the same balance before either     write completes. Row-level locks force serialization at the DB layer — the second request blocks until the first commits.

* **Why double-entry ledger alongside wallet balances?**
  - The `balance` column in `wallets` is a performance cache. The ledger is the source of truth. If they ever disagree, the ledger wins.        This is how every real financial system is built.

* **Why a separate mock bank server?**
  - The async webhook pattern is the most realistic part of this project. Running the bank as a genuinely separate process (different port,     HTTP calls between them) makes the distributed nature of payment systems tangible rather than simulated with a function call.

* **Why not Next.js as a tech stack?**
  - This is a client-side dashboard with no SEO requirements and no server-rendered pages. Next.js would add SSR complexity with zero           benefit here. Stack choices should be justified by the problem, not defaults.

---

## What's deliberately out of scope

- Real bank/UPI integration (requires RBI licensing and closed protocols)
- KYC, fraud detection, encryption at rest
- Production-grade secret management

These aren't left as gaps — they are honest acknowledgements of the limitations a portfolio project.

---
