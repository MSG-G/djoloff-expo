// @vitest-environment node
import { it, expect, vi, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { expo } from "../lib/expo.server";
import { DEFAULT_SETTINGS } from "../lib/visitors";
const login = { email: "test@example.org", password: randomUUID() };
function request(path: string, body?: unknown, cookie = "") {
  return expo(
    new Request("http://localhost/api/expo/" + path, {
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
      headers: { cookie, "x-expo": "1", "content-type": "application/json" },
    }),
  );
}
afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("protège les fiches et les réglages, invalide la session et évite les doubles envois", async () => {
  vi.stubEnv("TEAM_EMAIL", login.email);
  vi.stubEnv("TEAM_PASSWORD", login.password);
  vi.stubEnv("WHATSAPP_TOKEN", "test");
  vi.stubEnv("WHATSAPP_VERSION", "v1.0");
  const send = vi.fn(async () => Response.json({ messages: [{ id: "test" }] }));
  vi.stubGlobal("fetch", send);
  expect((await request("state")).status).toBe(401);
  expect((await request("settings", DEFAULT_SETTINGS)).status).toBe(401);
  expect((await request("login", { ...login, password: "incorrect" })).status).toBe(401);
  const cookie = (await request("login", login)).headers.get("set-cookie")!.split(";")[0]!;
  expect(
    (
      await request(
        "settings",
        { ...DEFAULT_SETTINGS, phoneNumberId: "123", numeroCommercial: "+221" },
        cookie,
      )
    ).status,
  ).toBe(200);
  const entry = {
    id: randomUUID(),
    prenom: "Awa",
    nom: "Test",
    telephone: "770000000",
    indicatif: "+221",
    fonction: "Test",
    besoin: "Table",
    accordWhatsapp: true,
    budget: null,
    canal: "qr",
  };
  expect((await request("register", { ...entry, canal: "accueil" })).status).toBe(401);
  expect((await request("register", { ...entry, telephone: "" })).status).toBe(400);
  for (let i = 0; i < 2; i++)
    expect((await (await request("register", entry)).json()).reference).toBe("EXPO-0001");
  await request("register", { ...entry, id: randomUUID(), accordWhatsapp: false });
  expect(send).toHaveBeenCalledTimes(1);
  expect((await (await request("state", undefined, cookie)).json()).visitors).toHaveLength(2);
  await request("logout", {}, cookie);
  expect((await request("state", undefined, cookie)).status).toBe(401);
});
it("inscription par code, bienvenue, expiration et révocation", async () => {
  vi.stubEnv("GMAIL_APP_PASSWORD", "");
  vi.stubEnv("RESEND_API_KEY", "fake");
  vi.stubEnv("EXPO_MAIL_FROM", "test@example.org");
  vi.stubEnv("TEAM_EMAIL", login.email);
  vi.stubEnv("TEAM_PASSWORD", login.password);
  const mails: string[] = [];
  vi.stubGlobal("fetch", async (_: string, opts: RequestInit) => {
    mails.push(JSON.parse(String(opts.body)).text);
    return Response.json({ id: "mock" });
  });
  const cookie = (r: Response) => r.headers.get("set-cookie")!.split(";")[0]!;
  const admin = cookie(await request("login", login));
  const member = { email: "Awa@example.org", name: "Awa" };
  const verify = (code = mails.at(-1)!.match(/\d{6}/)![0]) =>
    request("verify", { ...member, code });
  expect((await request("allow", member)).status).toBe(403);
  await request("signup", member);
  expect(mails).toHaveLength(0);
  await request("allow", member, admin);
  await request("signup", member);
  expect((await request("signup", member)).status).toBe(429);
  const code = mails[0]!.match(/\d{6}/)![0];
  expect((await verify("000000")).status).toBe(401);
  const verified = await verify(code);
  const session = cookie(verified);
  expect(await verified.json()).toEqual({ first: true, name: "Awa", sent: true });
  expect(mails[1]).toContain("Bienvenue, Awa");
  expect((await verify(code)).status).toBe(401);
  expect((await request("allow", member, session)).status).toBe(403);
  expect((await request("state", undefined, session)).status).toBe(200);
  await request("email-login", member);
  const again = await verify();
  expect((await again.json()).first).toBe(false);
  expect(mails).toHaveLength(3);
  await request("email-login", member);
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 601000);
  try {
    expect((await verify()).status).toBe(401);
  } finally {
    clock.mockRestore();
  }
  await request("revoke", member, admin);
  expect((await request("state", undefined, session)).status).toBe(401);
  expect((await request("state", undefined, cookie(again))).status).toBe(401);
});

it("envoie le code et la bienvenue via Gmail avec le bon expéditeur", async () => {
  vi.stubEnv("TEAM_EMAIL", login.email);
  vi.stubEnv("TEAM_PASSWORD", login.password);
  vi.stubEnv("GMAIL_APP_PASSWORD", "abcd efgh ijkl mnop");
  vi.stubEnv("EXPO_MAIL_FROM", "test@gmail.com");
  const sendMail = vi.fn(async (_mail: { text: string }) => ({ accepted: ["agent@example.org"] }));
  const createTransport = vi.fn(() => ({ sendMail, close: vi.fn() }));
  vi.doMock("nodemailer", () => ({ default: { createTransport } }));
  try {
    const admin = (await request("login", login)).headers.get("set-cookie")!.split(";")[0]!;
    const member = { email: "agent@example.org", name: "Awa" };
    await request("allow", member, admin);
    expect((await request("signup", member)).status).toBe(200);
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "smtp.gmail.com",
        secure: true,
        auth: { user: "test@gmail.com", pass: "abcdefghijklmnop" },
      }),
    );
    const code = sendMail.mock.calls[0]![0].text.match(/\d{6}/)![0];
    expect((await request("verify", { ...member, code })).status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(2);
    expect(sendMail).toHaveBeenLastCalledWith(
      expect.objectContaining({
        from: { name: "Djoloff Relax", address: "test@gmail.com" },
        to: member.email,
        text: expect.stringContaining("Bienvenue, Awa"),
      }),
    );
  } finally {
    vi.doUnmock("nodemailer");
  }
});
it("envoie aussi un code aux membres en attente depuis Connexion", async () => {
  vi.stubEnv("GMAIL_APP_PASSWORD", "");
  vi.stubEnv("EXPO_MAIL_FROM", "test@example.org");
  vi.stubEnv("RESEND_API_KEY", "fake");
  vi.stubEnv("TEAM_EMAIL", login.email);
  vi.stubEnv("TEAM_PASSWORD", login.password);
  let text = "";
  vi.stubGlobal("fetch", async (_: string, opts: RequestInit) => {
    text = JSON.parse(String(opts.body)).text;
    return Response.json({ id: "mock" });
  });
  const admin = (await request("login", login)).headers.get("set-cookie")!.split(";")[0]!;
  const email = "pending@example.org";
  await request("allow", { email }, admin);
  await request("email-login", { email });
  const code = text.match(/\d{6}/)![0];
  expect((await request("verify", { email, code })).status).toBe(422);
  expect((await request("verify", { email, code, name: "Test" })).status).toBe(200);
  expect(text).toContain("Bienvenue, Test");
});
it("réserve le rôle principal au compte désigné et empêche sa suppression", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { team } = await import("../lib/team.server");
  const db = new DatabaseSync(":memory:");
  try {
    const users = team(db);
    db.exec(
      "INSERT INTO team VALUES ('owner@example.org','admin'),('member@example.org','admin');INSERT INTO primary_admin VALUES(1,'owner@example.org')",
    );
    expect(users.isPrimary("owner@example.org")).toBe(true);
    expect(users.isPrimary("member@example.org")).toBe(false);
    expect(users.list()[0]?.["isPrimary"]).toBe(1);
    const r = await users.handle(
      "revoke",
      { email: "owner@example.org" },
      true,
      vi.fn(),
      vi.fn(),
      (data, status) => Response.json(data, { status: status ?? 200 }),
    );
    expect(r.status).toBe(403);
    expect(users.isPrimary("owner@example.org")).toBe(true);
  } finally {
    db.close();
  }
});
