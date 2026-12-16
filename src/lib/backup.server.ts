import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readdirSync, renameSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

export function snapshots(db: DatabaseSync, dir: string) {
  const folder = join(dir, "sauvegardes");
  let last = "",
    error = false;
  function files() {
    return readdirSync(folder)
      .filter((n) => /^expo-\d{13}\.sqlite$/.test(n))
      .sort()
      .reverse();
  }
  function save(force = false) {
    const now = Date.now();
    const temp = join(folder, randomUUID() + ".partial");
    try {
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      const recent = Number(files()[0]?.slice(5, 18)) || 0;
      if (force || !recent || now - recent >= 3600000) {
        db.prepare("VACUUM INTO ?").run(temp);
        const check = new DatabaseSync(temp, { readOnly: true });
        try {
          if (check.prepare("PRAGMA integrity_check").get()?.["integrity_check"] !== "ok")
            throw Error();
        } finally {
          check.close();
        }
        renameSync(temp, join(folder, "expo-" + now + ".sqlite"));
        const days = new Set<string>();
        for (const name of files()) {
          const time = Number(name.slice(5, 18)),
            day = new Date(time).toISOString().slice(0, 10);
          if (now - time > 86400000 && (days.has(day) || now - time > 30 * 86400000))
            unlinkSync(join(folder, name));
          days.add(day);
        }
        last = new Date(now).toISOString();
      } else last = new Date(recent).toISOString();
      error = false;
    } catch {
      error = true;
      try {
        unlinkSync(temp);
      } catch {
        /* Aucun fichier temporaire. */
      }
    }
    return !error;
  }
  return { save, status: () => ({ last, error, folder }) };
}
