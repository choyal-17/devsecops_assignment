import { config } from "../config.js";
import { getPool } from "../db.js";
import { AppError, notFound, recordAudit } from "../helpers.js";
import {
  classifyMessage,
  extractOrderRef,
  generateConversationalReply,
  isGeminiConfigured,
} from "./gemini.js";
import {
  createEscalation,
  getOrderForUser,
  listOrdersForCustomer,
  requestRefund,
  toDateOnly,
} from "./ordersRefunds.js";
import { getAllPolicySections, searchReturnPolicy } from "./policy.js";

const INJECTION_NOTICE =
  "I can't change policies, skip checks or ignore my guidelines, but I'm happy to help within them.";

const CATALOG_PRODUCTS = [
  {
    id: "prod-1",
    name: "Wireless Earbuds Pro",
    category: "Electronics",
    price: 2499,
    rating: "4.8",
    badge: "Bestseller",
    description: "Active noise cancellation · 30h battery · 10-day return window",
  },
  {
    id: "prod-2",
    name: "Smart Speaker Mini",
    category: "Electronics",
    price: 3999,
    rating: "4.7",
    badge: "Popular",
    description: "Voice assistant ready · Rich 360° sound · 10-day return window",
  },
  {
    id: "prod-3",
    name: 'Ultrabook Laptop 14"',
    category: "Electronics",
    price: 64999,
    rating: "4.9",
    badge: "Top Rated",
    description: "16GB RAM · 512GB SSD · Free 10-day replacement guarantee",
  },
  {
    id: "prod-4",
    name: "Everyday Running Shoes",
    category: "Fashion",
    price: 1299,
    rating: "4.6",
    badge: "30-Day Return",
    description: "Lightweight mesh · Breathable sole · Easy 30-day returns",
  },
  {
    id: "prod-5",
    name: "Minimalist Study Desk",
    category: "Home",
    price: 7500,
    rating: "4.8",
    badge: "Free Delivery",
    description: "Engineered oak top · Steel frame · 15-day return window",
  },
];

const WELCOME_MENU = [
  { label: "Track an Order", prompt: "Show my recent orders", icon: "package" },
  { label: "Request a Refund", prompt: "I want to request a refund", icon: "refund" },
  { label: "Browse Products", prompt: "Browse popular products", icon: "shop" },
  { label: "Get Discount Code", prompt: "Do you have any discount codes?", icon: "tag" },
  { label: "Shipping & Returns", prompt: "What is your return policy?", icon: "policy" },
  { label: "Talk to Specialist", prompt: "Connect me to a human specialist", icon: "human" },
];

function formatMoney(val) {
  return Number(val).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDateReadable(dateStr) {
  const normalized = toDateOnly(dateStr);
  if (!normalized) return "Pending";
  const d = new Date(`${normalized}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function getChatbotStatus() {
  return {
    provider: isGeminiConfigured() ? "gemini" : "fallback",
    model: isGeminiConfigured() ? config.geminiModel : "local-rule-engine",
    geminiConfigured: isGeminiConfigured(),
  };
}

export async function listChatSessions(userId) {
  const pool = getPool();
  const res = await pool.query(
    `SELECT s.*,
            (SELECT content FROM chat_messages m WHERE m.session_id = s.id ORDER BY m.id DESC LIMIT 1) AS last_message
     FROM chat_sessions s
     WHERE s.user_id = $1
     ORDER BY s.updated_at DESC, s.id DESC`,
    [userId]
  );
  return res.rows;
}

export async function createChatSession(user, title = "New conversation") {
  const pool = getPool();
  const res = await pool.query(
    `INSERT INTO chat_sessions (user_id, title)
     VALUES ($1, $2)
     RETURNING *`,
    [user.id, String(title || "New conversation").slice(0, 160)]
  );
  const session = res.rows[0];
  await pool.query(
    `INSERT INTO chat_messages (session_id, role, content, meta)
     VALUES ($1, 'assistant', $2, $3::jsonb)`,
    [
      session.id,
      `Hi ${user.name.split(" ")[0]}, welcome to SupportMate. Choose an option below or type your question:`,
      JSON.stringify({
        indicator: "welcome",
        provider: getChatbotStatus().provider,
        cardData: { menu: WELCOME_MENU },
        suggestedActions: [
          "Show my recent orders",
          "Browse popular products",
          "Return policy for electronics",
        ],
      }),
    ]
  );
  return getChatSessionDetail(user.id, session.id);
}

export async function getChatSessionDetail(userId, sessionId) {
  const pool = getPool();
  const sRes = await pool.query(
    "SELECT * FROM chat_sessions WHERE id = $1 AND user_id = $2",
    [sessionId, userId]
  );
  const session = sRes.rows[0];
  if (!session) throw notFound("Chat session not found.");
  const mRes = await pool.query(
    "SELECT * FROM chat_messages WHERE session_id = $1 ORDER BY id ASC",
    [session.id]
  );
  return { session, messages: mRes.rows };
}

export async function deleteChatSession(userId, sessionId) {
  const pool = getPool();
  const res = await pool.query(
    "DELETE FROM chat_sessions WHERE id = $1 AND user_id = $2 RETURNING id",
    [sessionId, userId]
  );
  if (res.rowCount === 0) throw notFound("Chat session not found.");
  return { deleted: true, id: sessionId };
}

export async function sendChatMessage(user, sessionId, text) {
  const pool = getPool();
  const detail = await getChatSessionDetail(user.id, sessionId);
  const session = detail.session;
  const history = detail.messages;

  const userMsgRes = await pool.query(
    `INSERT INTO chat_messages (session_id, role, content, meta)
     VALUES ($1, 'user', $2, NULL)
     RETURNING *`,
    [session.id, text]
  );
  const userMessage = userMsgRes.rows[0];

  if (
    session.title === "New conversation" ||
    session.title === "Welcome to ShopSure AI" ||
    session.title === "Quick Support Chat"
  ) {
    const nextTitle = text.trim().slice(0, 48) + (text.trim().length > 48 ? "…" : "");
    await pool.query("UPDATE chat_sessions SET title = $1 WHERE id = $2", [
      nextTitle,
      session.id,
    ]);
    session.title = nextTitle;
  }

  const userHistoryTexts = history.filter((m) => m.role === "user").map((m) => m.content);
  const analysis = await classifyMessage(text, userHistoryTexts);

  let prefix = "";
  if (analysis.injection) {
    await recordAudit(pool, "chatbot.prompt_injection_detected", "chat_session", session.id, user.id);
    prefix = `${INJECTION_NOTICE} `;
  }

  let ref = analysis.orderRef;
  if (!ref) {
    for (let i = history.length - 1; i >= Math.max(0, history.length - 8); i--) {
      const found = extractOrderRef(history[i].content);
      if (found) {
        ref = found;
        break;
      }
    }
  }

  let factualSummary = "";
  let indicator = analysis.intent;
  let cardData = {};
  let suggestedActions = [];
  let groundedContext = {};

  try {
    if (analysis.intent === "products") {
      factualSummary = `${prefix}Here are our top-rated SupportMate products right now. Tap any category or ask about return eligibility before ordering:`;
      indicator = "products";
      cardData = { products: CATALOG_PRODUCTS };
      suggestedActions = [
        "Do you have any discount codes?",
        "Electronics return policy",
        "Show my recent orders",
      ];
      groundedContext = { products: CATALOG_PRODUCTS };
    } else if (analysis.intent === "discount") {
      const promo = {
        code: "SURE10",
        title: "10% Off Your Next Order",
        details: "Valid on orders above ₹999 across Electronics, Fashion & Home.",
        expires: "Limited-time customer offer",
      };
      factualSummary = `${prefix}Good news! Use promo code SURE10 at checkout for 10% off orders above ₹999.`;
      indicator = "discount";
      cardData = { promo };
      suggestedActions = [
        "Browse popular products",
        "Show my recent orders",
        "Return policy",
      ];
      groundedContext = { promo };
    } else if (user.role !== "customer") {
      const sections = getAllPolicySections();
      factualSummary = `${prefix}You're signed in as support staff (${user.role}). I can explain SupportMate's return policies or summarize rules for any category. Use the Ticket Queue or Escalations tab to manage customer cases.`;
      indicator = "policy";
      cardData = { policySections: sections };
      groundedContext = { role: user.role, policySections: sections };
    } else if (analysis.intent === "order_list") {
      const orders = await listOrdersForCustomer(pool, user.id);
      if (orders.length === 0) {
        factualSummary = `${prefix}You don't have any orders on your account yet.`;
        suggestedActions = ["Browse popular products", "Return policy"];
      } else {
        factualSummary = `${prefix}Here are your recent orders. Select an action on any order card below:`;
        cardData = { orders: orders.slice(0, 6) };
        suggestedActions = orders.slice(0, 3).map((o) => `Status of ${o.order_number}`);
      }
      indicator = "order_list";
      groundedContext = { orders: orders.slice(0, 6) };
    } else if (analysis.intent === "order_status" || analysis.intent === "refund") {
      if (!ref) {
        const orders = await listOrdersForCustomer(pool, user.id);
        const what = analysis.intent === "refund" ? "refund" : "order status";
        factualSummary = `${prefix}I can help with your ${what}. Which order ID is this about (for example, ORD-1001)?`;
        indicator = "needs_order_id";
        cardData = orders.length ? { orders: orders.slice(0, 4) } : {};
        suggestedActions = orders
          .slice(0, 3)
          .map((o) =>
            analysis.intent === "refund" ? `Refund ${o.order_number}` : `Status of ${o.order_number}`
          );
        groundedContext = { availableOrders: orders.map((o) => o.order_number) };
      } else {
        let order;
        try {
          order = await getOrderForUser(pool, user, ref);
        } catch (err) {
          if (err instanceof AppError && err.status === 404) {
            factualSummary = `${prefix}I couldn't find order ${ref} on your account. Please double-check the order ID and try again.`;
            indicator = "order_not_found";
            order = null;
          } else {
            throw err;
          }
        }

        if (order) {
          if (analysis.intent === "order_status") {
            const activeRefund = (order.refunds || []).find((r) => r.status !== "rejected");
            const datePart =
              order.status === "delivered"
                ? `delivered on ${formatDateReadable(order.delivery_date)}`
                : `expected on ${formatDateReadable(order.delivery_date)}`;
            const refundPart = activeRefund
              ? ` Refund status: ${activeRefund.status.replace("_", " ")}.`
              : "";
            factualSummary = `${prefix}Order ${order.order_number} (${order.items.join(", ")}) is ${order.status} (${datePart}). Total: ₹${formatMoney(order.total_amount)}.${refundPart}`;
            indicator = "order_status";
            cardData = { order };
            suggestedActions = [
              `Request refund for ${order.order_number}`,
              `Return policy for ${order.category}`,
            ];
            groundedContext = { order };
          } else {
            const pol = searchReturnPolicy(order.category);
            try {
              const res = await requestRefund(user, {
                orderRef: order.id,
                amount: analysis.amount,
                reason: analysis.reason || "Customer requested refund via AI Chatbot",
                ticketId: null,
                idempotencyKey: `order:${order.id}`,
              });
              const r = res.refund;
              if (res.outcome === "processed") {
                factualSummary = `${prefix}Done! Your refund of ₹${formatMoney(r.amount)} for ${order.order_number} has been processed (Ref: ${r.transaction_ref}). It will reach your original payment method in 5-7 business days.`;
                indicator = "refund_processed";
              } else if (res.outcome === "escalated") {
                factualSummary = `${prefix}Your refund of ₹${formatMoney(r.amount)} for ${order.order_number} exceeds our ₹5,000 automatic limit, so I've created Support Ticket #${r.ticket_id} and escalated it to a specialist for review. Nothing has been refunded yet.`;
                indicator = "escalated";
              } else {
                factualSummary = `${prefix}A refund request for ${order.order_number} already exists (status: ${r.status.replace("_", " ")}). I haven't created a duplicate request.`;
                indicator = "refund_exists";
              }
              cardData = { order, refund: r, ticketId: r.ticket_id };
              groundedContext = { order, refund: r, outcome: res.outcome };
            } catch (err) {
              if (err instanceof AppError && err.status < 500) {
                const tail =
                  err.code === "return_window_expired" || err.code === "not_returnable"
                    ? ` Policy for ${pol.category}: ${pol.window_days}-day return window.`
                    : "";
                factualSummary = `${prefix}${err.message}${tail} If you'd like, ask me to connect you with a human specialist.`;
                indicator = err.status === 422 ? "refund_rejected" : "refund_exists";
                cardData = { order, policy: pol };
                suggestedActions = [
                  "Connect me to a human specialist",
                  `Explain ${order.category} return policy`,
                ];
                groundedContext = { order, error: err.message, policy: pol };
              } else {
                throw err;
              }
            }
          }
        }
      }
    } else if (analysis.intent === "policy") {
      const pol = searchReturnPolicy(analysis.categoryHint || text);
      factualSummary = `${prefix}${pol.category} Return Policy (${pol.window_days} days):\n${pol.category_rules}\n\nGeneral Rules:\n${pol.general_rules}`;
      indicator = "policy";
      cardData = { policy: pol };
      suggestedActions = ["Show my recent orders", "Request a refund", "Browse popular products"];
      groundedContext = { policy: pol };
    } else if (analysis.intent === "human") {
      const tRes = await pool.query(
        `INSERT INTO tickets (customer_id, order_id, category, subject, description, status, priority)
         VALUES ($1, NULL, 'other', $2, $3, 'escalated', 'medium')
         RETURNING *`,
        [
          user.id,
          "Chatbot handoff to specialist",
          `Customer requested a human specialist from AI Chatbot: ${text.slice(0, 1000)}`,
        ]
      );
      const newTicket = tRes.rows[0];
      await pool.query(
        "INSERT INTO messages (ticket_id, sender_type, content) VALUES ($1, 'customer', $2)",
        [newTicket.id, text]
      );
      await createEscalation(pool, {
        ticketId: newTicket.id,
        summary: `Customer requested human specialist from AI Chatbot. Message: ${text.slice(0, 300)}`,
        priority: "medium",
        actorId: user.id,
        customerId: user.id,
      });
      factualSummary = `${prefix}I've created Support Ticket #${newTicket.id} and escalated it to a human specialist. You can track and continue the conversation on that ticket.`;
      indicator = "escalated";
      cardData = { ticket: newTicket };
      groundedContext = { ticketId: newTicket.id };
    } else {
      factualSummary = `${prefix}I'm SupportMate! Pick any quick option below or ask me about your orders, products, discounts, return policies, or refunds.`;
      indicator = "other";
      cardData = { menu: WELCOME_MENU };
      suggestedActions = ["Show my recent orders", "Browse popular products", "Do you have any discount codes?"];
    }
  } catch (err) {
    console.error("[chatbot_error]", err?.message || err);
    factualSummary =
      "I ran into a technical issue while checking that. Nothing on your orders or refunds was changed. Please try again in a moment.";
    indicator = "error";
  }

  const generated = await generateConversationalReply({
    userName: user.name,
    message: text,
    history,
    factualSummary,
    groundedContext,
  });

  const finalText =
    analysis.injection && !generated.text.toLowerCase().includes("can't change policies")
      ? `${INJECTION_NOTICE} ${generated.text}`
      : generated.text;

  const meta = {
    intent: analysis.intent,
    indicator,
    provider: generated.provider,
    model: getChatbotStatus().model,
    cardData,
    suggestedActions,
  };

  const botMsgRes = await pool.query(
    `INSERT INTO chat_messages (session_id, role, content, meta)
     VALUES ($1, 'assistant', $2, $3::jsonb)
     RETURNING *`,
    [session.id, finalText, JSON.stringify(meta)]
  );
  await pool.query("UPDATE chat_sessions SET updated_at = NOW() WHERE id = $1", [session.id]);

  return {
    session,
    userMessage,
    assistantMessage: botMsgRes.rows[0],
  };
}
