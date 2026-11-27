import bcrypt from "bcryptjs";
import pg from "pg";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";

const { Pool, types } = pg;

// Return PostgreSQL NUMERIC (OID 1700) as JS float and DATE (OID 1082) as YYYY-MM-DD string
types.setTypeParser(1700, (val) => (val === null ? null : parseFloat(val)));
types.setTypeParser(1082, (val) => val);

let activePool = null;

export function getPool() {
  if (!activePool) {
    activePool = new Pool({ connectionString: config.databaseUrl });
  }
  return activePool;
}

export function setPool(customPool) {
  activePool = customPool;
}

export async function query(text, params = []) {
  return getPool().query(text, params);
}

export async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore rollback errors
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (activePool && typeof activePool.end === "function") {
    await activePool.end();
  }
  activePool = null;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'customer',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  order_number VARCHAR(20) NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'placed',
  category VARCHAR(40) NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_amount NUMERIC(10, 2) NOT NULL,
  delivery_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tickets (
  id SERIAL PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
  subject VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(30) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  priority VARCHAR(10) NOT NULL DEFAULT 'medium',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS messages (
  id SERIAL PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  sender_type VARCHAR(10) NOT NULL,
  content TEXT NOT NULL,
  meta JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refunds (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  ticket_id INTEGER REFERENCES tickets(id) ON DELETE SET NULL,
  amount NUMERIC(10, 2) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending_review',
  requested_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  idempotency_key VARCHAR(120) NOT NULL UNIQUE,
  transaction_ref VARCHAR(60),
  decision_note VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS escalations (
  id SERIAL PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  refund_id INTEGER REFERENCES refunds(id) ON DELETE SET NULL,
  summary TEXT NOT NULL,
  priority VARCHAR(10) NOT NULL DEFAULT 'high',
  assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
  decision VARCHAR(20) NOT NULL DEFAULT 'pending',
  internal_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ticket_notes (
  id SERIAL PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_events (
  id SERIAL PRIMARY KEY,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(60) NOT NULL,
  entity_type VARCHAR(30) NOT NULL,
  entity_id INTEGER,
  detail JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_sessions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL DEFAULT 'New conversation',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  session_id INTEGER NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL,
  content TEXT NOT NULL,
  meta JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_orders_customer_id ON orders(customer_id);
CREATE INDEX IF NOT EXISTS ix_tickets_customer_id ON tickets(customer_id);
CREATE INDEX IF NOT EXISTS ix_tickets_order_id ON tickets(order_id);
CREATE INDEX IF NOT EXISTS ix_tickets_status ON tickets(status);
CREATE INDEX IF NOT EXISTS ix_tickets_priority ON tickets(priority);
CREATE INDEX IF NOT EXISTS ix_messages_ticket_created ON messages(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS ix_refunds_order_id ON refunds(order_id);
CREATE INDEX IF NOT EXISTS ix_refunds_ticket_id ON refunds(ticket_id);
CREATE INDEX IF NOT EXISTS ix_refunds_status ON refunds(status);
CREATE INDEX IF NOT EXISTS ix_escalations_ticket_id ON escalations(ticket_id);
CREATE INDEX IF NOT EXISTS ix_escalations_decision ON escalations(decision);
CREATE INDEX IF NOT EXISTS ix_ticket_notes_ticket_id ON ticket_notes(ticket_id);
CREATE INDEX IF NOT EXISTS ix_audit_events_action ON audit_events(action);
CREATE INDEX IF NOT EXISTS ix_chat_sessions_user_updated ON chat_sessions(user_id, updated_at);
CREATE INDEX IF NOT EXISTS ix_chat_messages_session_created ON chat_messages(session_id, created_at);
`;

export async function initDb() {
  await getPool().query(SCHEMA_SQL);
}

const DEMO_USERS = [
  ["Ayushi", "ayushi@example.com", "Customer@123", "customer"],
  ["Ayush", "ayush@example.com", "Customer@123", "customer"],
  ["Khushal", "khushal@support.example.com", "Staff@12345", "agent"],
  ["Admin", "admin@support.example.com", "Admin@12345", "admin"],
];

const DEMO_ORDERS = [
  ["ORD-1001", "ayushi@example.com", "delivered", "electronics", ["Wireless Earbuds"], 2499, 3, null],
  ["ORD-1002", "ayushi@example.com", "delivered", "electronics", ["Smart Speaker"], 3999, 25, null],
  ["ORD-1003", "ayushi@example.com", "delivered", "electronics", ['Ultrabook Laptop 14"'], 64999, 4, null],
  ["ORD-1004", "ayushi@example.com", "shipped", "fashion", ["Linen Shirt", "Belt"], 1899, null, 2],
  ["ORD-1005", "ayushi@example.com", "delivered", "fashion", ["Running Shoes"], 1299, 12, null],
  ["ORD-2001", "ayush@example.com", "delivered", "home", ["Study Desk"], 7500, 2, null],
  ["ORD-2002", "ayush@example.com", "delivered", "fashion", ["Cotton Kurta"], 999, 1, null],
];

function offsetDateISO(daysOffset) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export async function seedIfEmpty() {
  await initDb();
  const pool = getPool();

  // If DB was previously seeded with old demo emails, update them seamlessly so demo logins always work
  await pool.query(
    `UPDATE users SET name = 'Ayushi', email = 'ayushi@example.com' WHERE email = 'aarav@example.com'`
  );
  await pool.query(
    `UPDATE users SET name = 'Ayush', email = 'ayush@example.com' WHERE email = 'diya@example.com'`
  );
  await pool.query(
    `UPDATE users SET name = 'Khushal', email = 'khushal@support.example.com' WHERE email = 'agent@support.example.com'`
  );

  const existing = await pool.query("SELECT id FROM users LIMIT 1");
  if (existing.rowCount > 0) return false;

  await withTransaction(async (client) => {
    const userMap = {};
    for (const [name, email, password, role] of DEMO_USERS) {
      const hash = await bcrypt.hash(password, 10);
      const res = await client.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, email, role`,
        [name, email.toLowerCase(), hash, role]
      );
      userMap[email] = res.rows[0];
    }

    for (const [num, ownerEmail, status, cat, items, total, ago, eta] of DEMO_ORDERS) {
      const deliveryDate = ago !== null ? offsetDateISO(-ago) : offsetDateISO(eta ?? 2);
      await client.query(
        `INSERT INTO orders (order_number, customer_id, status, category, items, total_amount, delivery_date)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)`,
        [num, userMap[ownerEmail].id, status, cat, JSON.stringify(items), total, deliveryDate]
      );
    }

    const ayushiId = userMap["ayushi@example.com"].id;
    const ord1004 = await client.query("SELECT id FROM orders WHERE order_number = 'ORD-1004'");

    const ticketRes = await client.query(
      `INSERT INTO tickets (customer_id, order_id, subject, description, category, priority, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        ayushiId,
        ord1004.rows[0]?.id ?? null,
        "Where is my shirt order?",
        "Order ORD-1004 was supposed to arrive yesterday.",
        "delivery",
        "medium",
        "open",
      ]
    );

    await client.query(
      `INSERT INTO messages (ticket_id, sender_type, content, meta)
       VALUES ($1, 'customer', $2, NULL),
              ($1, 'agent', $3, $4::jsonb)`,
      [
        ticketRes.rows[0].id,
        "Order ORD-1004 was supposed to arrive yesterday.",
        "Order ORD-1004 is shipped (expected soon). Total ₹1,899.00.",
        JSON.stringify({ intent: "order_status", indicator: "order_status" }),
      ]
    );

    const chatRes = await client.query(
      `INSERT INTO chat_sessions (user_id, title)
       VALUES ($1, $2)
       RETURNING id`,
      [ayushiId, "Support Chat"]
    );
    await client.query(
      `INSERT INTO chat_messages (session_id, role, content, meta)
       VALUES ($1, 'assistant', $2, $3::jsonb)`,
      [
        chatRes.rows[0].id,
        "Hi Ayushi, how can I help you today?",
        JSON.stringify({
          indicator: "welcome",
          cardData: {
            menu: [
              { label: "Track an Order", prompt: "Show my recent orders", icon: "package" },
              { label: "Request a Refund", prompt: "I want to request a refund", icon: "refund" },
              { label: "Browse Products", prompt: "Browse popular products", icon: "shop" },
              { label: "Get Discount Code", prompt: "Do you have any discount codes?", icon: "tag" },
              { label: "Shipping & Returns", prompt: "What is your return policy?", icon: "policy" },
              { label: "Talk to Specialist", prompt: "Connect me to a human specialist", icon: "human" },
            ],
          },
          suggestedActions: [
            "Check status of ORD-1004",
            "Browse popular products",
            "Request refund for ORD-1001",
          ],
        }),
      ]
    );
  });

  return true;
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  seedIfEmpty()
    .then((seeded) => {
      console.log(seeded ? "Seeded PostgreSQL demo data." : "Database already has data; skipped.");
      return closePool();
    })
    .catch((err) => {
      console.error("Failed to seed database:", err);
      process.exit(1);
    });
}
