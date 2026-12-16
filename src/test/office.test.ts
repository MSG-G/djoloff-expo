// @vitest-environment node
import { it, expect, vi, afterEach } from "vitest";
import { createHmac, randomUUID } from "node:crypto";
import { expo } from "../lib/expo.server";
import { initialSale, DEFAULT_SETTINGS } from "../lib/visitors";
const base = "http://localhost/api/expo/";
const request = (path: string, data?: unknown, cookie = "") =>
  expo(
    new Request(base + path, {
      method: data ? "POST" : "GET",
      body: JSON.stringify(data),
      headers: { cookie, "content-type": "application/json", "x-expo": "1" },
    }),
  );
const session = async (p: Promise<Response>) => (await p).headers.get("set-cookie")!.split(";")[0]!;
const admin = () => {
  const password = randomUUID();
  vi.stubEnv("TEAM_EMAIL", "boss@example.org");
  vi.stubEnv("TEAM_PASSWORD", password);
  return session(request("login", { email: "boss@example.org", password }));
};
const visitor = () => ({
  id: randomUUID(),
  prenom: "Awa",
  nom: "Test",
  indicatif: "+221",
  telephone: "770000000",
  canal: "qr",
  fonction: "Test",
  besoin: "Table",
  budget: 120000,
  accordWhatsapp: false,
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("limite les droits par profil et protège les fiches contre les modifications simultanées", async () => {
  const boss = await admin();
  vi.stubEnv("RESEND_API_KEY", "fake");
  vi.stubEnv("GMAIL_APP_PASSWORD", "");
  vi.stubEnv("EXPO_MAIL_FROM", "test@example.org");
  let text = "";
  vi.stubGlobal("fetch", async (_: string, opts: RequestInit) => {
    text = JSON.parse(String(opts.body)).text;
    return Response.json({ id: "mock" });
  });
  const email = "agent@example.org";
  await request("allow", { email }, boss);
  await request("signup", { name: "Awa", email });
  const agent = await session(request("verify", { email, code: text.match(/\d{6}/)![0] }));
  const v = visitor();
  const key = { id: v.id, version: 0 };
  const sale = { ...initialSale, stage: "devis", quote: 99000 };
  const edit = { ...key, fields: v, sale, withdraw: false };
  expect((await request("register", { ...v, canal: "accueil" }, agent)).status).toBe(200);
  expect((await (await request("state", undefined, agent)).json()).visitors).toHaveLength(1);
  expect((await request("allow", { email: "someone@example.org" }, agent)).status).toBe(403);
  expect((await request("settings", DEFAULT_SETTINGS, agent)).ok).toBe(false);
  expect((await request("role", { email, role: "admin" }, agent)).status).toBe(404);
  expect((await request("edit", { ...edit, sale: { ...sale, quote: null } }, agent)).status).toBe(
    400,
  );
  expect((await request("edit", edit, agent)).status).toBe(200);
  expect((await request("edit", edit, boss)).status).toBe(409);
  const state = async (cookie: string) => await (await request("state", undefined, cookie)).json();
  const first = await state(agent);
  expect(first.actor.name).toBe("Awa");
  expect(first.admin).toBe(false);
  expect(first.members).toEqual([]);
  expect(first.owners).toContainEqual(first.actor);
  expect(first.activity).toHaveLength(1);
  expect(first.activity[0].registered).toHaveLength(1);
  expect(first.activity[0].quotes).toHaveLength(1);
  expect(
    (await request("register", { ...visitor(), canal: "accueil", agentId: first.actor.id }, boss))
      .status,
  ).toBe(409);
  expect(
    (
      await request(
        "edit",
        {
          ...edit,
          version: 1,
          sale: { ...sale, ownerId: "local", owner: "incorrect", quote: 125000 },
        },
        boss,
      )
    ).status,
  ).toBe(200);
  const changed = await state(boss);
  expect(changed.visitors[0].sale.owner).toBe("Administration locale");
  expect(changed.visitors[0].quotedBy.name).toBe("Awa");
  expect(changed.activity[0].assigned).toBe(1);
  expect(changed.activity[0].quotes).toHaveLength(0);
  expect(
    (await request("edit", { ...edit, version: 2, sale: { ...sale, stage: "vente" } }, boss))
      .status,
  ).toBe(200);
  expect((await state(boss)).activity[0].sales[0].amount).toBe(99000);
  expect((await state(agent)).activity[0].quotes).toHaveLength(1);
  expect((await request("delete", { ...key, version: 3 }, agent)).status).toBe(403);
  expect((await request("delete", { ...key, version: 3 }, boss)).status).toBe(200);
  expect((await request("register", v)).status).toBe(410);
  expect((await (await request("register", visitor())).json()).reference).toBe("EXPO-0002");
});
it("vérifie la signature Meta, le consentement et empêche les doubles envois", async () => {
  const boss = await admin();
  vi.stubEnv("WHATSAPP_APP_SECRET", "secret");
  vi.stubEnv("WHATSAPP_TOKEN", "test");
  vi.stubEnv("WHATSAPP_VERSION", "v1.0");
  const send = vi.fn(async () => Response.json({ messages: [{ id: "message1" }] }));
  vi.stubGlobal("fetch", send);
  const v = { ...visitor(), accordWhatsapp: true };
  await request("register", v);
  await request(
    "settings",
    { ...DEFAULT_SETTINGS, phoneNumberId: "123", numeroCommercial: "+221" },
    boss,
  );
  const key = { id: v.id, version: 0 };
  expect((await request("resend", key, boss)).status).toBe(200);
  expect((await request("resend", key, boss)).status).toBe(409);
  const body = JSON.stringify({
    entry: [{ changes: [{ value: { statuses: [{ id: "message1", status: "delivered" }] } }] }],
  });
  const hook = (secret: string) =>
    expo(
      new Request(base + "whatsapp", {
        method: "POST",
        body,
        headers: {
          "x-hub-signature-256":
            "sha256=" + createHmac("sha256", secret).update(body).digest("hex"),
        },
      }),
    );
  expect((await hook("bad")).status).toBe(403);
  expect((await hook("secret")).status).toBe(200);
  const first = async () => (await (await request("state", undefined, boss)).json()).visitors[0];
  expect((await first()).statut).toBe("livre");
  expect(
    (
      await request(
        "edit",
        {
          ...key,
          version: 2,
          fields: { ...v, telephone: "771234567" },
          withdraw: false,
          sale: initialSale,
        },
        boss,
      )
    ).status,
  ).toBe(200);
  expect((await first()).accordWhatsapp).toBe(false);
  expect((await request("resend", { ...key, version: 3 }, boss)).status).toBe(400);
  expect(send).toHaveBeenCalledTimes(1);
});
it("inclut les anciens agents d’accueil parmi les responsables sans changer leur historique", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { staff } = await import("../lib/activity.server");
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(
      "CREATE TABLE team(email TEXT PRIMARY KEY,name TEXT);CREATE TABLE reception(email TEXT PRIMARY KEY);INSERT INTO team VALUES ('a@example.org','Awa'),('b@example.org','Awa'); INSERT INTO reception VALUES ('a@example.org')",
    );
    const members = staff(db);
    const a = members.identify("a@example.org");
    const b = members.identify("b@example.org");
    expect(a?.name).toBe("Awa");
    expect(a?.id).not.toBe(b?.id);
    expect(members.owners).toContainEqual(a);
    expect(members.owners).toContainEqual(b);
  } finally {
    db.close();
  }
});
it("calcule les devis PDF côté serveur, conserve les versions et refuse les éditions concurrentes", async () => {
  const boss = await admin();
  const v = visitor();
  await request("register", v);
  const items = [
    { label: "Fauteuil", quantity: 2, price: 125000 },
    { label: "Table basse", quantity: 1, price: 95000 },
  ];
  const payload = { id: v.id, version: 0, items, total: 1 };
  expect((await request("quote", payload)).status).toBe(403);
  expect((await request("quote", { ...payload, items: [] }, boss)).ok).toBe(false);
  expect(
    (
      await request(
        "quote",
        { ...payload, items: [{ label: "T", quantity: 1.5, price: 10 }] },
        boss,
      )
    ).ok,
  ).toBe(false);
  const quote = await (await request("quote", payload, boss)).json();
  expect(quote.revision).toBe(1);
  expect(quote.client).toBe("Awa Test");
  const state = async () =>
    (await (await request("state", undefined, boss)).json()).visitors.find(
      (x: { id: string }) => x.id === v.id,
    );
  const before = await state();
  expect(before.sale.quote).toBe(345000);
  expect(before.sale.stage).toBe("prepare");
  expect((await request("quote", payload, boss)).status).toBe(409);
  const revised = await (
    await request("quote", { ...payload, version: 1, items: items.slice(0, 1) }, boss)
  ).json();
  expect(revised.revision).toBe(2);
  const after = await state();
  expect(after.sale.quote).toBe(250000);
  expect(after.quotedBy).toEqual(before.quotedBy);
});
it("joint le PDF au modèle WhatsApp et bloque un deuxième envoi", async () => {
  const boss = await admin();
  vi.stubEnv("WHATSAPP_TOKEN", "");
  const v = { ...visitor(), accordWhatsapp: true };
  await request("register", v);
  const q = await (
    await request(
      "quote",
      { id: v.id, version: 0, items: [{ label: "Table", quantity: 2, price: 3000 }] },
      boss,
    )
  ).json();
  const data = { id: v.id, number: q.number, requested: true, version: 1 };
  expect((await request("send-quote", data)).status).toBe(403);
  expect((await request("send-quote", data, boss)).status).toBe(400);
  await request("settings", { ...DEFAULT_SETTINGS, phoneNumberId: "123", testMode: false }, boss);
  vi.stubEnv("WHATSAPP_TOKEN", "fake");
  vi.stubEnv("WHATSAPP_VERSION", "v22.0");
  vi.stubEnv("WHATSAPP_QUOTE_TEMPLATE", "devis");
  let prefix = "",
    recipient = "",
    media = "";
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    if (url.endsWith("/media")) {
      const file = (options.body as FormData).get("file") as File;
      prefix = await file.slice(0, 5).text();
      return Response.json({ id: "pdf" });
    }
    const message = JSON.parse(String(options.body));
    recipient = message.to;
    media = message.template.components[0].parameters[0].document.id;
    return Response.json({ messages: [{ id: "sent" }] });
  });
  expect((await request("send-quote", data, boss)).status).toBe(200);
  expect([prefix, recipient, media]).toEqual(["%PDF-", "221770000000", "pdf"]);
  expect((await request("send-quote", { ...data, version: 2 }, boss)).status).toBe(409);
});
it("protège le catalogue, verrouille les commandes et empêche une seconde facture", async () => {
  const boss = await admin(),
    v = visitor();
  const product = { label: "Fauteuil", category: "Salon", price: 120000, version: 0, active: true };
  expect((await request("product", product)).status).toBe(403);
  expect((await request("product", product, boss)).ok).toBe(true);
  expect((await request("backup", {})).status).toBe(403);
  await request("register", v);
  const quote = {
    id: v.id,
    version: 0,
    items: [{ label: product.label, quantity: 2, price: product.price }],
  };
  const { number } = await (await request("quote", quote, boss)).json();
  const run = async (action: string, version: number) =>
    (await request("trade", { action, id: v.id, number, version, issuer: "Djoloff Relax" }, boss))
      .status;
  expect(await run("order", 1)).toBe(200);
  expect(await run("order", 1)).toBe(409);
  expect(await run("pay", 2)).toBe(409);
  expect(await run("invoice", 2)).toBe(200);
  expect(await run("invoice", 3)).toBe(409);
  expect(await run("cancel", 3)).toBe(409);
  expect((await request("quote", { ...quote, version: 3 }, boss)).status).toBe(409);
  expect((await request("delete", { id: v.id, version: 3 }, boss)).status).toBe(409);
  expect(await run("deliver", 3)).toBe(200);
  expect(await run("pay", 4)).toBe(200);
  const state = await (await request("state", undefined, boss)).json();
  const record = state.visitors.find((x: { id: string }) => x.id === v.id);
  expect(record.order.invoice.items).toEqual(quote.items);
  expect(record.sale.quote).toBe(240000);
  expect(record.order.invoice.number).toMatch(/^FAC-\d{6}$/);
});
it("relance seulement le client ayant demandé un rappel, une fois par jour", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { remind } = await import("../lib/reminders.server");
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(
      "CREATE TABLE fiches(id TEXT PRIMARY KEY,data TEXT);CREATE TABLE reminders(phone TEXT,day TEXT,PRIMARY KEY(phone,day))",
    );
    const v = {
      ...visitor(),
      accordWhatsapp: true,
      sale: { ...initialSale, follow: "2026-12-17", remind: false },
    };
    const save = () =>
      db.prepare("INSERT OR REPLACE INTO fiches VALUES(?,?)").run(v.id, JSON.stringify(v));
    const mock = vi.fn(async () => Response.json({ messages: [{ id: "mock" }] }));
    vi.stubGlobal("fetch", mock);
    vi.stubEnv("WHATSAPP_FOLLOW_TEMPLATE", "relance_test");
    vi.stubEnv("WHATSAPP_VERSION", "v22.0");
    vi.stubEnv("WHATSAPP_TOKEN", "fake");
    const tick = () =>
      remind(
        db,
        { ...DEFAULT_SETTINGS, phoneNumberId: "123", testMode: false },
        new Date("2026-12-17T10:00:00Z"),
      );
    save();
    await tick();
    expect(mock).not.toHaveBeenCalled();
    v.sale.remind = true;
    save();
    await tick();
    await tick();
    expect(mock).toHaveBeenCalledTimes(1);
  } finally {
    db.close();
  }
});
