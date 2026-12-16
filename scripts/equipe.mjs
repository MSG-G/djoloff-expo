import { randomBytes, scryptSync } from "node:crypto";
import { join } from "node:path";
import { homedir } from "node:os";
import { mkdirSync, writeFileSync } from "node:fs";
const email = process.argv[2];
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || ""))
  throw Error("Utilisez npm run equipe -- votre@adresse.sn");
const dir =
  process.env.EXPO_DATA_DIR ||
  join(process.env.LOCALAPPDATA || join(homedir(), ".local", "share"), "DjoloffExpo");
mkdirSync(dir, { recursive: true, mode: 0o700 });
const password = randomBytes(24).toString("base64url");
const salt = randomBytes(16).toString("hex");
const digest = scryptSync(password, salt, 32).toString("hex");
writeFileSync(join(dir, "team.json"), JSON.stringify({ email, salt, digest }), {
  mode: 0o600,
  flag: process.argv[3] === "--reset" ? "w" : "wx",
});
console.log(
  "Compte équipe créé. Conservez ce mot de passe dans votre gestionnaire puis fermez ce terminal.",
);
console.log(password);
