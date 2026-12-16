import { remind, remindersReady } from "./reminders.server";
import { initCommerce, saveProduct, trade } from "./commerce.server";
import { snapshots } from "./backup.server";
import { quoteReady, shareQuote } from "./quote-whatsapp.server";
import { staff, activity } from "./activity.server";
import { saveQuote, modify, storeRecord, sending, webhook } from "./office.server";
import { team, mailReady } from "./team.server";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, scryptSync, createHash, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { z } from "zod";
import {
  DEFAULT_SETTINGS,
  visitorInputSchema,
  registerVisitor,
  type Visitor,
  type Settings,
} from "./visitors";
import {
  localTrial,
  permitted,
  reserveTrial,
  trialRequest,
  hasTrialKey,
} from "./meta-trial.server";
function testing() {
  return import.meta.env.MODE === "test" ? null : localTrial(directory());
}
let backups: ReturnType<typeof snapshots> | undefined;
let db: DatabaseSync;
const sessions = new Map<string, { end: number; email: string | null }>();
const attempts: number[] = [];
const hash = (s: string) => createHash("sha256").update(s).digest();
const schema = visitorInputSchema.extend({
  id: z.string().uuid(),
  canal: z.enum(["qr", "accueil"]),
});
const config = z.object({
  formUrl: z
    .string()
    .max(300)
    .refine((v) => !v || (/^https?:\/\//.test(v) && URL.canParse(v))),
  phoneNumberId: z.string().regex(/^\d{0,40}$/),
  templateName: z.string().regex(/^[a-z0-9_]{1,80}$/),
  templateLang: z.string().regex(/^[a-zA-Z_]{2,10}$/),
  numeroCommercial: z.string().max(30),
  testMode: z.boolean(),
});
function directory() {
  return (
    process.env["EXPO_DATA_DIR"] ||
    join(process.env["LOCALAPPDATA"] || join(homedir(), ".local", "share"), "DjoloffExpo")
  );
}
function database() {
  if (!db) {
    const dir = directory();
    if (import.meta.env.MODE !== "test")
      mkdirSync(dir, {
        recursive: true,
        mode: 448,
      });
    db = new DatabaseSync(import.meta.env.MODE === "test" ? ":memory:" : join(dir, "expo.sqlite"));
    db.exec(
      "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS wa_messages(message TEXT PRIMARY KEY,visitor TEXT UNIQUE); CREATE TABLE IF NOT EXISTS fiches(seq INTEGER PRIMARY KEY,id TEXT UNIQUE,data TEXT); CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY,data TEXT)",
    );
    initCommerce(db);
    db.exec("CREATE TABLE IF NOT EXISTS reminders(phone TEXT, day TEXT,PRIMARY KEY(phone,day))");
    if (import.meta.env.MODE !== "test") {
      backups = snapshots(db, dir);
      backups.save();
      const timer = setInterval(() => backups?.save(), 36e5).unref();
      const task = setInterval(() => {
        if (testing() || !process.env["WHATSAPP_FOLLOW_TEMPLATE"]) return;
        db.prepare("DELETE FROM reminders WHERE day<?").run(new Date().toISOString().slice(0, 10));
        remind(db, settings()).catch(() => console.error("Relance indisponible"));
      }, 6e4).unref();
      import.meta.hot?.dispose(() => {
        clearInterval(timer);
        clearInterval(task);
      });
    }
  }
  return db;
}
function settings(): Settings {
  const row = database().prepare("SELECT data FROM config WHERE id=1").get();
  return row ? JSON.parse(String(row["data"])) : DEFAULT_SETTINGS;
}
function ready(s: Settings) {
  const t = testing();
  if (t) return !!t.sender && hasTrialKey(directory());
  return !!(
    process.env["WHATSAPP_TOKEN"] &&
    /^v\d+\.\d+$/.test(process.env["WHATSAPP_VERSION"] || "") &&
    s.phoneNumberId &&
    s.numeroCommercial.trim()
  );
}
async function send(v: Visitor, s: Settings) {
  const t = testing();
  if (s.testMode || !v.accordWhatsapp || v.exemple || v.simule) return;
  if (t && (!permitted(v, t) || !reserveTrial(database()))) return;
  sending.add(v.id);
  try {
    const response = t
      ? await trialRequest(directory(), t, v)
      : await fetch(
          "https://graph.facebook.com/" +
            process.env["WHATSAPP_VERSION"] +
            "/" +
            s.phoneNumberId +
            "/messages",
          {
            method: "POST",
            signal: AbortSignal.timeout(8e3),
            headers: {
              Authorization: "Bearer " + process.env["WHATSAPP_TOKEN"],
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              messaging_product: "whatsapp",
              to: v.indicatif.slice(1) + v.telephone,
              type: "template",
              template: {
                name: s.templateName,
                language: { code: s.templateLang },
                components: [
                  {
                    type: "body",
                    parameters: [v.prenom, v.besoin, v.reference, s.numeroCommercial].map(
                      (text) => ({
                        type: "text",
                        text: text.replace(/\s+/g, " "),
                      }),
                    ),
                  },
                ],
              },
            }),
          },
        );
    const message = response.ok ? (await response.json()).messages?.[0]?.id : null;
    v.statut = message ? "envoye" : "echec";
    if (message)
      database().prepare("INSERT OR REPLACE INTO wa_messages VALUES(?,?)").run(message, v.id);
  } catch {
    v.statut = "echec";
  } finally {
    sending.delete(v.id);
  }
  storeRecord(database(), v);
}
export async function expo(request: Request) {
  const url = new URL(request.url);
  const path = url.pathname.slice("/api/expo/".length);
  if (path === "whatsapp") return webhook(request, database());
  const now = Date.now();
  const sid =
    request.headers.get("cookie")?.match(/(?:^|;\s*)expo=([a-f0-9]{64})(?:;|$)/)?.[1] || "";
  for (const [key, { end }] of sessions) if (end <= now) sessions.delete(key);
  const userEmail = sessions.get(sid)?.email;
  const directoryTeam = sessions.has(sid) ? staff(database()) : null;
  const actor = directoryTeam?.identify(userEmail);
  const auth = !!actor;
  const primary = typeof userEmail === "string" && team(database()).isPrimary(userEmail);
  const admin = userEmail === null || primary;
  const reply = (data: unknown, status = 200, cookie = "") =>
    Response.json(data, {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        ...(cookie
          ? {
              "Set-Cookie":
                "expo=" +
                cookie +
                "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
                (cookie === "deleted" ? 0 : 28800) +
                (url.protocol === "https:" || process.env["EXPO_SECURE"] === "1" ? "; Secure" : ""),
            }
          : {}),
      },
    });
  if (request.method === "GET" && path === "photo" && auth) {
    const row = database()
      .prepare("SELECT photo FROM products WHERE id=?")
      .get(url.searchParams.get("id") || "");
    return row?.["photo"]
      ? new Response(Buffer.from(String(row["photo"]).split(",")[1]!, "base64"), {
          headers: {
            "Content-Type": "image/jpeg",
            "Cache-Control": "private, no-store",
          },
        })
      : reply({}, 404);
  }
  if (request.method === "GET" && path === "state") {
    if (!auth) return reply({}, 401);
    const s = settings();
    const records: Visitor[] = database()
      .prepare("SELECT data FROM fiches WHERE data!='{}' ORDER BY seq DESC")
      .all()
      .map((r) => JSON.parse(String(r["data"])));
    return reply({
      admin,
      primary,
      products: database()
        .prepare(
          "SELECT id,label,category,price,version,active,photo IS NOT NULL AS hasPhoto FROM products ORDER BY label",
        )
        .all(),
      backup: admin ? backups?.status() : void 0,
      actor,
      owners: directoryTeam!.owners,
      activity: activity(records, directoryTeam!.agents).filter(
        (r) => admin || r.person.id === actor?.id,
      ),
      members: admin ? team(database()).list() : [],
      mailReady: mailReady(),
      visitors: records,
      counter: records.length,
      settings: admin
        ? s
        : {
            ...DEFAULT_SETTINGS,
            testMode: s.testMode,
            numeroCommercial: s.numeroCommercial,
          },
      trialActive: !!testing(),
      trialPhone: admin ? testing()?.recipient : undefined,
      configured: ready(s),
      quoteReady: !testing() && quoteReady(s),
      remindersReady: !testing() && remindersReady(s),
    });
  }
  if (
    request.method !== "POST" ||
    request.headers.get("content-type") !== "application/json" ||
    request.headers.get("x-expo") !== "1" ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return reply({}, 403);
  if (
    Number(request.headers.get("content-length")) >
    (path === "product" && admin ? 36e4 : path === "quote" && auth ? 65536 : 16384)
  )
    return reply({}, 413);
  const body = await request.json().catch(() => null);
  function open(email: string | null, data: object) {
    const key = randomBytes(32).toString("hex");
    sessions.delete(sid);
    sessions.set(key, {
      end: Date.now() + 288e5,
      email,
    });
    return reply(data, 200, key);
  }
  if (["allow", "revoke", "signup", "email-login", "verify"].includes(path))
    return team(database()).handle(
      path,
      body,
      admin,
      (email) => {
        for (const [id, user] of sessions) if (user.email === email) sessions.delete(id);
      },
      open,
      reply,
    );
  if (path === "login") {
    const { TEAM_EMAIL, TEAM_PASSWORD } = process.env;
    const file = join(directory(), "team.json");
    const account =
      !TEAM_EMAIL && !TEAM_PASSWORD && existsSync(file)
        ? JSON.parse(readFileSync(file, "utf8"))
        : null;
    if (!account && (!TEAM_EMAIL || !TEAM_PASSWORD || TEAM_PASSWORD.length < 14))
      return reply({}, 503);
    while (attempts.length && attempts[0]! < now - 6e4) attempts.shift();
    if (attempts.length >= 10) return reply({}, 429);
    if (
      typeof body?.password !== "string" ||
      !(account
        ? timingSafeEqual(
            scryptSync(body.password, account.salt, 32),
            Buffer.from(account.digest, "hex"),
          )
        : timingSafeEqual(hash(body.password), hash(TEAM_PASSWORD!))) ||
      body.email !== (account?.email ?? TEAM_EMAIL)
    ) {
      attempts.push(now);
      return reply({}, 401);
    }
    return open(null, {});
  }
  if (path === "logout") {
    sessions.delete(sid);
    return reply({}, 200, "deleted");
  }
  if (path === "product") return reply({}, admin ? saveProduct(database(), body) : 403);
  if (path === "trade") return reply({}, actor ? trade(database(), body, actor) : 403);
  if (path === "backup") return reply({}, !admin ? 403 : backups?.save(true) ? 200 : 500);
  if (path === "settings" && admin) {
    const parsed = config.safeParse(body);
    if (!parsed.success) return reply({}, 400);
    database()
      .prepare("INSERT OR REPLACE INTO config VALUES(1,?)")
      .run(JSON.stringify(parsed.data));
    return reply({});
  }
  if (testing() && ["send-quote", "resend"].includes(path)) return reply({}, 403);
  if (path === "send-quote" || path === "confirm-quote") {
    if (!auth) return reply({}, 403);
    return reply({}, await shareQuote(database(), body, actor, settings(), path === "send-quote"));
  }
  if (path === "quote") {
    if (!auth) return reply({}, 403);
    const quote = saveQuote(database(), body, actor, settings().numeroCommercial);
    return quote ? reply(quote) : reply({}, 409);
  }
  if (["edit", "resend", "delete"].includes(path)) {
    if (!auth) return reply({}, 403);
    const options = settings();
    return reply(
      {},
      await modify(
        database(),
        path,
        body,
        admin,
        actor,
        ready(options) && !options.testMode ? (v) => send(v, options) : null,
      ),
    );
  }
  if (path !== "register") return reply({}, auth ? 404 : 401);
  const input = schema.safeParse(body);
  if (!input.success) return reply({}, 400);
  if (input.data.canal === "accueil" && !auth) return reply({}, 401);
  if (
    input.data.canal === "accueil" &&
    body.agentId &&
    body.agentId !== "legacy" &&
    body.agentId !== actor?.id
  )
    return reply({}, 409);
  const d = database();
  const s = settings();
  d.exec("BEGIN IMMEDIATE");
  let v: Visitor;
  let fresh = false;
  try {
    const row = d.prepare("SELECT data FROM fiches WHERE id=?").get(input.data.id);
    if (row) v = JSON.parse(String(row["data"]));
    else {
      const counter = Number(d.prepare("SELECT MAX(seq) AS n FROM fiches").get()?.["n"] || 0);
      v = registerVisitor(
        {
          visitors: [],
          counter,
          settings: s,
        },
        input.data,
        {
          online: true,
          now: new Date(),
        },
      ).visitor;
      if (input.data.canal === "accueil" && actor && body.agentId !== "legacy")
        v.recordedBy = actor;
      d.prepare("INSERT INTO fiches(id,data) VALUES(?,?)").run(v.id, JSON.stringify(v));
      fresh = true;
    }
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
  if (!v.id) return reply({}, 410);
  if (fresh && v.statut === "attente_envoi" && ready(s)) await send(v, s);
  return reply({
    reference: v.reference,
    createdAt: v.createdAt,
    version: v.version ?? 0,
    statut: v.statut,
    simule: v.simule,
  });
}
