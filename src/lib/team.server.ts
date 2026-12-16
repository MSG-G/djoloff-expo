import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
function localGmail() {
  if (process.platform !== "win32" || import.meta.env.MODE === "test") return false;
  const directory =
    process.env["EXPO_DATA_DIR"] || join(process.env["LOCALAPPDATA"] || "", "DjoloffExpo");
  return (
    existsSync(join(directory, "gmail-windows.xml")) && existsSync(resolve("scripts/mail.ps1"))
  );
}
function sendLocal(to: string, subject: string, text: string) {
  return new Promise<boolean>((done) => {
    const child = execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-File", resolve("scripts/mail.ps1"), "-SendMail"],
      { windowsHide: true, timeout: 28000 },
      (err) => done(!err),
    );
    child.stdin?.on("error", () => done(false));
    child.stdin?.end(Buffer.from(JSON.stringify({ to, subject, text })).toString("base64"));
  });
}
import { randomInt, createHash, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";

const validName = (name: string) => /^\p{L}[\p{L}\p{M} ’'-]*$/u.test(name);
const emailSchema = z.string().trim().max(254).email().toLowerCase();
type Challenge = { digest: Buffer; expires: number; attempts: number; name: string };
const codes = new Map<string, Challenge>();
const digest = (code: string) => createHash("sha256").update(code).digest();
export function mailReady() {
  return (
    localGmail() ||
    !!(
      (process.env["GMAIL_APP_PASSWORD"] || process.env["RESEND_API_KEY"]) &&
      process.env["EXPO_MAIL_FROM"]
    )
  );
}
async function deliver(to: string, subject: string, text: string) {
  try {
    const user = process.env["EXPO_MAIL_FROM"];
    const pass = process.env["GMAIL_APP_PASSWORD"]?.replace(/\s/g, "");
    if (user && pass) {
      const { default: mailer } = await import("nodemailer");
      const transport = mailer.createTransport({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 8000,
        auth: { user, pass },
      });
      try {
        const result = await transport.sendMail({
          from: { name: "Djoloff Relax", address: user },
          to,
          subject,
          text,
          disableFileAccess: true,
          disableUrlAccess: true,
        });
        return result.accepted.length > 0;
      } finally {
        transport.close();
      }
    }
    if (localGmail() && !(user && process.env["RESEND_API_KEY"]))
      return sendLocal(to, subject, text);
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env["RESEND_API_KEY"],
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(7000),
      body: JSON.stringify({ from: process.env["EXPO_MAIL_FROM"], to: [to], subject, text }),
    });
    return result.ok && Boolean((await result.json()).id);
  } catch {
    return false;
  }
}
export function team(db: DatabaseSync) {
  db.exec("CREATE TABLE IF NOT EXISTS team(email TEXT PRIMARY KEY, name TEXT)");
  db.exec(
    "CREATE TABLE IF NOT EXISTS primary_admin (id INTEGER PRIMARY KEY CHECK(id=1),email TEXT NOT NULL UNIQUE REFERENCES team(email) ON DELETE RESTRICT)",
  );
  const isPrimary = (email: string) =>
    Boolean(
      db
        .prepare(
          "SELECT 1 FROM primary_admin JOIN team USING(email) WHERE email=? AND name IS NOT NULL",
        )
        .get(email),
    );
  const lookup = (email: string) => db.prepare("SELECT name FROM team WHERE email=?").get(email);
  return {
    isPrimary,

    list: () =>
      db
        .prepare(
          "SELECT email,name, id IS NOT NULL AS isPrimary FROM team LEFT JOIN primary_admin USING(email) ORDER BY isPrimary DESC,email",
        )
        .all(),
    async handle(
      path: string,
      body: unknown,
      admin: boolean,
      revoke: (email: string) => void,
      open: (email: string, data: object) => Response,
      reply: (data: object, status?: number) => Response,
    ) {
      const parsed = z
        .object({
          email: emailSchema,
          name: z.string().trim().max(60).optional(),
          code: z.string().optional(),
        })
        .safeParse(body);
      if (!parsed.success) return reply({}, 400);
      const { email, name, code } = parsed.data;
      if (path === "allow" || path === "revoke") {
        if (!admin) return reply({}, 403);
        if (path === "allow") {
          db.prepare("INSERT OR IGNORE INTO team(email) VALUES(?)").run(email);
        } else {
          if (isPrimary(email)) return reply({}, 403);
          db.prepare("DELETE FROM team WHERE email=?").run(email);
          codes.delete(email);
          revoke(email);
        }
        return reply({});
      }
      const member = lookup(email);
      const now = Date.now();
      const token = codes.get(email);
      if (path === "verify") {
        if (!member || !token || token.expires <= now || token.attempts >= 5) {
          codes.delete(email);
          return reply({}, 401);
        }
        token.attempts++;
        if (!code || !timingSafeEqual(token.digest, digest(code))) return reply({}, 401);
        const first = member["name"] === null;
        const display = first ? token.name || name || "" : String(member["name"]);
        if (first && !validName(display)) return reply({}, 422);
        codes.delete(email);
        if (first) {
          db.prepare("UPDATE team SET name=? WHERE email=?").run(display, email);
        }
        const sent = first
          ? await deliver(
              email,
              "Bienvenue dans l’équipe Djoloff Relax !",
              "Bienvenue, " +
                display +
                " !\n\nVotre compte Djoloff Expo est actif. Vous pouvez désormais enregistrer les visiteurs et suivre leurs demandes. Pour revenir, ouvrez l’espace équipe et demandez un code avec cette adresse.\n\nL’équipe Djoloff Relax",
            )
          : false;
        if (!lookup(email)) return reply({}, 403);
        return open(email, { first, name: display, sent });
      }
      if (!mailReady()) return reply({}, 503);
      if (path === "signup" && (!name || !validName(name))) return reply({}, 400);
      if (!member) return reply({});
      if (token && token.expires > now + 540000) return reply({}, 429);
      const value = randomInt(100000, 1000000).toString();
      const challenge = {
        digest: digest(value),
        expires: now + 600000,
        attempts: 0,
        name: path === "signup" ? name || "" : "",
      };
      codes.set(email, challenge);
      const sent = await deliver(
        email,
        "Votre code Djoloff Expo",
        (member["name"] ? "Bonjour " + member["name"] + " !\n\n" : "") +
          "Votre code de vérification est " +
          value +
          ".\n\nIl est valable 10 minutes. Ne le partagez pas. Si vous n’avez pas demandé ce code, ignorez ce message.\n\nDjoloff Relax",
      );
      if (!sent) {
        if (codes.get(email) === challenge) codes.delete(email);
        return reply({}, 502);
      }
      return reply({});
    },
  };
}
