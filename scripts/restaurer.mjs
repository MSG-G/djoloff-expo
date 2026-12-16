import { DatabaseSync } from "node:sqlite";
import { mkdirSync, copyFileSync, constants } from "node:fs";
import { resolve, join } from "node:path";
const [source, target] = process.argv.slice(2);
if (!source || !target)
  throw Error("Usage : node scripts/restaurer.mjs sauvegarde.sqlite nouveau-dossier");
function verify(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    if (db.prepare("pragma integrity_check").get().integrity_check !== "ok")
      throw Error("Sauvegarde endommagée");
    return db.prepare("select count(*) as n from fiches").get().n;
  } finally {
    db.close();
  }
}
const rows = verify(source);
mkdirSync(resolve(target), { mode: 0o700 });
const output = join(target, "expo.sqlite");
copyFileSync(source, output, constants.COPYFILE_EXCL);
if (verify(output) !== rows) throw Error("Vérifiez la restauration");
console.log("Restauration vérifiée dans", output);
