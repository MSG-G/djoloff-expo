import type { DatabaseSync } from "node:sqlite";
import { sending, storeRecord } from "./office.server";
import type { Visitor, Settings } from "./visitors";

export function remindersReady(s: Settings) {
  return !!(
    !s.testMode &&
    s.phoneNumberId &&
    process.env["WHATSAPP_TOKEN"] &&
    /^v\d+\.\d+$/.test(process.env["WHATSAPP_VERSION"] || "") &&
    /^[a-z0-9_]{1,80}$/.test(process.env["WHATSAPP_FOLLOW_TEMPLATE"] || "")
  );
}
export async function remind(db: DatabaseSync, s: Settings, now = new Date()) {
  if (!remindersReady(s) || now.getUTCHours() < 9 || now.getUTCHours() >= 18) return;
  const day = now.toISOString().slice(0, 10);
  const rows = db
    .prepare(
      "SELECT id FROM fiches WHERE json_extract(data,'$.sale.follow')=? AND json_extract(data,'$.sale.remind')=1",
    )
    .all(day);
  for (const row of rows) {
    const id = String(row["id"]);
    if (sending.has(id)) continue;
    const current = db.prepare("SELECT data FROM fiches WHERE id=?").get(id);
    const v: Visitor = JSON.parse(String(current?.["data"] ?? "{}"));
    const phone = v.indicatif?.slice(1) + v.telephone;
    if (
      !v.sale?.remind ||
      v.sale.follow !== day ||
      !v.accordWhatsapp ||
      v.exemple ||
      v.simule ||
      v.reminder?.date === day ||
      ["visite", "vente", "perdu"].includes(v.sale.stage) ||
      !/^\d{7,15}$/.test(phone)
    )
      continue;
    if (!db.prepare("INSERT OR IGNORE INTO reminders VALUES(?,?)").run(phone, day).changes)
      continue;
    sending.add(id);
    try {
      v.reminder = { date: day, status: "À vérifier" };
      storeRecord(db, v);
      const response = await fetch(
        "https://graph.facebook.com/" +
          process.env["WHATSAPP_VERSION"] +
          "/" +
          s.phoneNumberId +
          "/messages",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + process.env["WHATSAPP_TOKEN"],
            "Content-Type": "application/json",
          },
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: phone,
            type: "template",
            template: {
              name: process.env["WHATSAPP_FOLLOW_TEMPLATE"],
              language: { code: s.templateLang },
              components: [{ type: "body", parameters: [{ type: "text", text: v.prenom }] }],
            },
          }),
        },
      );
      const latest: Visitor = JSON.parse(
        String(db.prepare("SELECT data FROM fiches WHERE id=?").get(id)?.["data"] ?? "{}"),
      );
      if (latest.reminder?.date === day) {
        latest.reminder.status =
          response.ok && (await response.json()).messages?.[0]?.id ? "Acceptée par Meta" : "Échec";
        storeRecord(db, latest);
      }
    } catch {
      /* En cas de doute, jamais de second envoi automatique. */
    } finally {
      sending.delete(id);
    }
    return;
  }
}
