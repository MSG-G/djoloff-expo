import { linesSchema, total } from "./quote";
import { initialSale } from "./visitors";
import { staff } from "./activity.server";
import type { Agent } from "./visitors";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { saleSchema, visitorInputSchema, type Visitor } from "./visitors";

const key = z.object({ id: z.string().uuid(), version: z.number().int().nonnegative() });
const changes = key.extend({
  fields: visitorInputSchema.omit({ accordWhatsapp: true }),
  sale: saleSchema,
  withdraw: z.boolean(),
});
export const sending = new Set<string>();
export function storeRecord(db: DatabaseSync, v: Visitor) {
  v.version = (v.version ?? 0) + 1;
  db.prepare("UPDATE fiches SET data=? WHERE id=?").run(JSON.stringify(v), v.id);
}
export function saveQuote(db: DatabaseSync, body: unknown, actor: Agent, contact: string) {
  const parsed = key.extend({ items: linesSchema }).safeParse(body);
  if (!parsed.success) return null;
  const { id, version, items } = parsed.data;
  const row = db.prepare("SELECT data FROM fiches WHERE id=?").get(id);
  if (!row || sending.has(id)) return null;
  const v: Visitor = JSON.parse(String(row["data"]));
  if (v.order || !v.id || (v.version ?? 0) !== version) return null;
  const sale = v.sale ?? initialSale;
  if (sale.stage === "vente" && sale.quote !== total(items)) return null;
  const issued = new Date().toISOString();
  const revision = (v.document?.revision ?? 0) + 1;
  const document = {
    items,
    author: actor.name,
    contact,
    client: v.prenom + " " + v.nom,
    phone: v.indicatif + " " + v.telephone,
    issued,
    revision,
    number: "DEV-" + v.reference + "-V" + revision,
  };
  v.quotedBy ??= { ...actor, at: issued };
  v.document = document;
  v.sale = {
    ...sale,
    quote: total(items),
    stage: sale.stage === "vente" ? "vente" : "prepare",
  };
  storeRecord(db, v);
  return document;
}
export async function modify(
  db: DatabaseSync,
  path: string,
  body: unknown,
  admin: boolean,
  actor: Agent,
  dispatch: ((v: Visitor) => Promise<void>) | null,
) {
  const parsed = key.safeParse(body);
  if (!parsed.success) return 400;
  const { id, version } = parsed.data;
  const raw = db.prepare("SELECT data FROM fiches WHERE id=?").get(id);
  if (!raw) return 404;
  const v: Visitor = JSON.parse(String(raw["data"]));
  if (!v.id || (v.version ?? 0) !== version || sending.has(id)) return 409;
  if (v.order && path === "delete") return 409;
  if (path === "delete") {
    if (!admin) return 403;
    // Conserver la séquence et la clé de déduplication sans les données personnelles.
    db.prepare("UPDATE fiches SET data='{}' WHERE id=?").run(id);
    db.prepare("DELETE FROM wa_messages WHERE visitor=?").run(id);
    return 200;
  }
  if (path === "resend") {
    if (!admin) return 403;
    if (
      !dispatch ||
      !v.accordWhatsapp ||
      v.simule ||
      !["attente_envoi", "echec"].includes(v.statut)
    )
      return 400;
    await dispatch(v);
    return String(v.statut) === "envoye" ? 200 : 502;
  }
  const data = changes.safeParse(body);
  if (!data.success) return 400;
  const { fields, sale, withdraw } = data.data;
  if (v.order && (sale.stage !== "vente" || sale.quote !== v.sale?.quote)) return 409;
  if (["prepare", "devis", "vente"].includes(sale.stage) && !sale.quote) return 400;
  if (v.document && sale.stage !== "vente") sale.quote = total(v.document.items);
  if (sale.ownerId) {
    const owner = staff(db).owners.find((a) => a.id === sale.ownerId);
    if (owner) sale.owner = owner.name;
    else if (sale.ownerId === v.sale?.ownerId) sale.owner = v.sale.owner;
    else return 400;
  } else if (sale.owner && sale.owner !== v.sale?.owner) return 400;
  const at = new Date().toISOString();
  if (!v.quotedBy && sale.quote && !v.sale?.quote && sale.stage !== "vente")
    v.quotedBy = { ...actor, at };
  if (sale.stage === "vente" && v.sale?.stage !== "vente") v.soldBy = { ...actor, at };
  if (sale.stage !== "vente") delete v.soldBy;
  if (withdraw || fields.telephone !== v.telephone || fields.indicatif !== v.indicatif) {
    v.accordWhatsapp = false;
    v.simule = false;
    v.statut = "sans_accord";
    db.prepare("DELETE FROM wa_messages WHERE visitor=?").run(id);
  }
  if (
    sale.remind &&
    (!v.accordWhatsapp || !sale.follow || ["visite", "vente", "perdu"].includes(sale.stage))
  )
    sale.remind = false;
  storeRecord(db, { ...v, ...fields, sale });
  return 200;
}
const payload = z.object({
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            statuses: z.array(z.object({ id: z.string(), status: z.string() })).optional(),
          }),
        }),
      ),
    }),
  ),
});
export async function webhook(request: Request, db: DatabaseSync) {
  const params = new URL(request.url).searchParams;
  const secret = process.env["WHATSAPP_APP_SECRET"];
  const token = process.env["WHATSAPP_VERIFY_TOKEN"];
  if (
    request.method === "GET" &&
    token &&
    params.get("hub.mode") === "subscribe" &&
    params.get("hub.verify_token") === token
  )
    return new Response(params.get("hub.challenge"));
  if (request.method !== "POST" || !secret) return new Response(null, { status: 403 });
  const raw = await request.text();
  const expected = Buffer.from("sha256=" + createHmac("sha256", secret).update(raw).digest("hex"));
  const actual = Buffer.from(request.headers.get("x-hub-signature-256") || "");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
    return new Response(null, { status: 403 });
  const event = payload.safeParse(await new Response(raw).json().catch(() => null));
  if (!event.success) return new Response(null, { status: 400 });
  for (const entry of event.data.entry)
    for (const change of entry.changes)
      for (const item of change.value.statuses ?? []) {
        const row = db
          .prepare(
            "SELECT data FROM fiches JOIN wa_messages ON fiches.id=wa_messages.visitor WHERE wa_messages.message=?",
          )
          .get(item.id);
        if (!row) continue;
        const v: Visitor = JSON.parse(String(row["data"]));
        if (!v.accordWhatsapp || v.statut === "livre") continue;
        if (["read", "delivered"].includes(item.status)) v.statut = "livre";
        else if (item.status === "failed") v.statut = "echec";
        else continue;
        storeRecord(db, v);
      }
  return new Response("OK");
}
