import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Visitor } from "./visitors";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
const options = z.object({
  sender: z.string().regex(/^\d{10,20}$/),
  recipient: z.string().regex(/^221\d{9}$/),
  version: z.string().regex(/^v\d+\.\d+$/),
});
type Trial = z.infer<typeof options>;
export function localTrial(dir: string): Trial | null {
  const file = join(dir, "meta-test.json");
  if (!existsSync(file)) return null;
  try {
    return options.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return { sender: "", recipient: "", version: "" };
  }
}
export function permitted(v: Visitor, t: Trial) {
  return (
    !!t.sender &&
    v.accordWhatsapp &&
    !v.simule &&
    !v.exemple &&
    v.indicatif === "+221" &&
    v.telephone === t.recipient.slice(3)
  );
}
export function reserveTrial(db: DatabaseSync, now = Date.now()) {
  db.exec("CREATE TABLE IF NOT EXISTS trial_limit(id INTEGER PRIMARY KEY,at INTEGER NOT NULL)");
  return !!db
    .prepare(
      "INSERT INTO trial_limit VALUES(1,?) ON CONFLICT(id) DO UPDATE SET at=excluded.at WHERE trial_limit.at<=?",
    )
    .run(now, now - 60000).changes;
}
export function hasTrialKey(dir: string) {
  return process.platform === "win32" && existsSync(join(dir, "meta-test.xml"));
}
export async function trialRequest(dir: string, t: Trial, v: Visitor) {
  if (!permitted(v, t)) throw Error("Destinataire non autorisé.");
  const { stdout } = await promisify(execFile)(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "$ErrorActionPreference='Stop';[Console]::Write((Import-Clixml -LiteralPath $env:DJ_TRIAL_KEY).GetNetworkCredential().Password)",
    ],
    {
      windowsHide: true,
      timeout: 6000,
      env: { ...process.env, DJ_TRIAL_KEY: join(dir, "meta-test.xml") },
    },
  );
  if (!/^[a-zA-Z0-9._-]{32,4096}$/.test(stdout)) throw Error("Jeton indisponible.");
  return fetch("https://graph.facebook.com/" + t.version + "/" + t.sender + "/messages", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: { Authorization: "Bearer " + stdout, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: t.recipient,
      type: "template",
      template: { name: "hello_world", language: { code: "en_US" } },
    }),
  });
}
