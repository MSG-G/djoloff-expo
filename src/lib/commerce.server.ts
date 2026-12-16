import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { sending, storeRecord } from "./office.server";
import type { Agent, Visitor } from "./visitors";
import { total } from "./quote";

export function initCommerce(db: DatabaseSync) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS products(id TEXT PRIMARY KEY,label TEXT NOT NULL,category TEXT NOT NULL,price INTEGER,photo TEXT,active INTEGER,version INTEGER);CREATE TABLE IF NOT EXISTS invoice_seq(n INTEGER PRIMARY KEY AUTOINCREMENT)",
  );
}
const product = z.object({
  id: z.string().uuid().optional(),
  label: z.string().trim().min(1).max(150),
  category: z.string().trim().min(1).max(60),
  price: z.number().int().positive().max(1e12),
  photo: z
    .string()
    .max(350000)
    .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/)
    .nullable()
    .optional(),
  active: z.boolean(),
  version: z.number().int().nonnegative(),
});
export function saveProduct(db: DatabaseSync, body: unknown) {
  const result = product.safeParse(body);
  if (!result.success) return 400;
  const { id, label, category, price, active, photo, version } = result.data;
  if (!id) {
    db.prepare("INSERT INTO products VALUES(?,?,?,?,?,?,1)").run(
      randomUUID(),
      label,
      category,
      price,
      photo ?? null,
      +active,
    );
    return 200;
  }
  return db
    .prepare(
      "UPDATE products SET label=?,category=?,price=?,active=?,photo=CASE WHEN ? THEN photo ELSE ? END,version=version+1 WHERE id=? AND version=?",
    )
    .run(label, category, price, +active, +(photo === undefined), photo ?? null, id, version)
    .changes
    ? 200
    : 409;
}

const action = z.object({
  id: z.string().uuid(),
  version: z.number().int(),
  number: z.string(),
  action: z.enum(["order", "cancel", "deliver", "invoice", "pay"]),
  issuer: z.string().trim().max(400).optional(),
});
export function trade(db: DatabaseSync, body: unknown, actor: Agent) {
  const input = action.safeParse(body);
  if (!input.success) return 400;
  const { id, version, number, action: op, issuer } = input.data;
  if (sending.has(id)) return 409;
  db.exec("BEGIN IMMEDIATE");
  try {
    const row = db.prepare("SELECT data FROM fiches WHERE id=?").get(id);
    const v: Visitor = JSON.parse(String(row?.["data"] ?? "{}"));
    const q = v.document,
      order = v.order,
      sale = v.sale;
    if (!q || !sale || v.version !== version || number !== q.number || v.exemple) return 409;
    const at = new Date().toISOString(),
      event = { ...actor, at };
    if (op === "order") {
      if (
        order ||
        sale.stage === "perdu" ||
        q.client !== v.prenom + " " + v.nom ||
        q.phone !== v.indicatif + " " + v.telephone ||
        sale.quote !== total(q.items)
      )
        return 409;
      v.order = { number: q.number.replace(/^DEV-/, "CMD-"), created: event, previous: sale.stage };
      sale.stage = "vente";
      sale.remind = false;
      v.soldBy ??= event;
    } else {
      if (!order) return 409;
      if (op === "cancel" && !order.invoice && !order.delivered) {
        sale.stage = order.previous;
        if (sale.stage !== "vente") delete v.soldBy;
        delete v.order;
      } else if (op === "deliver" && !order.delivered) order.delivered = event;
      else if (op === "invoice" && !order.invoice && issuer) {
        const seq = db.prepare("INSERT INTO invoice_seq DEFAULT VALUES").run().lastInsertRowid;
        order.invoice = {
          ...q,
          number: "FAC-" + String(seq).padStart(6, "0"),
          issued: at,
          author: actor.name,
          issuer,
          orderNumber: order.number,
        };
      } else if (op === "pay" && order.invoice && !order.paid) order.paid = event;
      else return 409;
    }
    storeRecord(db, v);
    db.exec("COMMIT");
    return 200;
  } finally {
    if (db.isTransaction) db.exec("ROLLBACK");
  }
}
