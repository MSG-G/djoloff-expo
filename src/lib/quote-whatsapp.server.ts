import { readFileSync, existsSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { sending, storeRecord } from "./office.server";
import { quoteDestination, amount, total } from "./quote";
import type { Visitor, Agent, Settings } from "./visitors";
import { buildQuotePdf } from "./quote-pdf";

export function quoteReady(s: Settings) {
  return Boolean(
    !s.testMode &&
    s.phoneNumberId &&
    process.env["WHATSAPP_TOKEN"] &&
    /^v\d+\.\d+$/.test(process.env["WHATSAPP_VERSION"] || "") &&
    /^[a-z0-9_]+$/.test(process.env["WHATSAPP_QUOTE_TEMPLATE"] || ""),
  );
}
const key = z.object({
  id: z.string().uuid(),
  version: z.number().int(),
  number: z.string(),
  requested: z.literal(true),
});
export async function shareQuote(
  db: DatabaseSync,
  body: unknown,
  actor: Agent,
  s: Settings,
  direct: boolean,
) {
  const input = key.safeParse(body);
  if (!input.success) return 400;
  const { id, version, number } = input.data;
  const raw = db.prepare("SELECT data FROM fiches WHERE id=?").get(id);
  if (!raw || sending.has(id)) return 409;
  const v: Visitor = JSON.parse(String(raw["data"]));
  const q = v.document;
  if (!q || q.number !== number || q.shared || version !== v.version) return 409;
  const recipient = quoteDestination(v);
  if (!recipient) return 403;
  if (direct && !quoteReady(s)) return 400;
  sending.add(id);
  try {
    if (direct) {
      const fileName = q.number + ".pdf";
      const logo = readFileSync(
        existsSync("public/djoloff-relax.jpeg")
          ? "public/djoloff-relax.jpeg"
          : ".output/public/djoloff-relax.jpeg",
      );
      const pdf = await (
        await buildQuotePdf(q, "data:image/jpeg;base64," + logo.toString("base64"))
      ).getBlob();
      const base =
        "https://graph.facebook.com/" +
        process.env["WHATSAPP_VERSION"] +
        "/" +
        s.phoneNumberId +
        "/";
      const headers = { Authorization: "Bearer " + process.env["WHATSAPP_TOKEN"] };
      const form = new FormData();
      form.set("messaging_product", "whatsapp");
      form.set("type", "application/pdf");
      form.set("file", pdf, fileName);
      const upload = await fetch(base + "media", {
        method: "POST",
        headers,
        body: form,
        signal: AbortSignal.timeout(12000),
      });
      const mediaId = upload.ok && (await upload.json()).id;
      if (!mediaId) return 502;
      const payload = {
        messaging_product: "whatsapp",
        to: recipient.phone,
        type: "template",
        template: {
          name: process.env["WHATSAPP_QUOTE_TEMPLATE"],
          language: { code: s.templateLang },
          components: [
            {
              type: "header",
              parameters: [{ type: "document", document: { id: mediaId, filename: fileName } }],
            },
            {
              type: "body",
              parameters: [v.prenom, q.number, amount(total(q.items))].map((text) => ({
                type: "text",
                text,
              })),
            },
          ],
        },
      };
      const message = await fetch(base + "messages", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });
      if (!message.ok || !(await message.json()).messages?.[0]?.id) return 502;
    }
    q.shared = { by: actor.name, at: new Date().toISOString(), method: direct ? "meta" : "manual" };
    if (v.sale && !["vente", "perdu"].includes(v.sale.stage)) v.sale.stage = "devis";
    storeRecord(db, v);
    return 200;
  } catch {
    return 502;
  } finally {
    sending.delete(id);
  }
}
