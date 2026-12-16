import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Agent, Visitor } from "./visitors";
import { team } from "./team.server";
export const localAdmin = { id: "local", name: "Administration locale" };
export function staff(db: DatabaseSync) {
  const people = team(db)
    .list()
    .filter((r) => r["name"] !== null)
    .map((r) => ({
      id: createHash("sha256").update(String(r["email"])).digest("hex"),
      name: String(r["name"]),
      email: String(r["email"]),
    }));
  const agents = [localAdmin, ...people.map(({ id, name }) => ({ id, name }))];

  return {
    agents,
    owners: agents,
    identify(email: string | null | undefined): Agent | undefined {
      if (email === null) return localAdmin;
      const p = people.find((p) => p.email === email);
      return p ? { id: p.id, name: p.name } : undefined;
    },
  };
}
export function activity(visitors: Visitor[], agents: Agent[]) {
  const rows = new Map<
    string,
    {
      person: Agent;
      registered: string[];
      quotes: string[];
      sales: { at: string; amount: number }[];
      assigned: number;
      due: number;
    }
  >();
  function row(person: Agent) {
    if (!rows.has(person.id))
      rows.set(person.id, { person, registered: [], quotes: [], sales: [], assigned: 0, due: 0 });
    return rows.get(person.id)!;
  }
  agents.forEach(row);
  const today = new Date().toISOString().slice(0, 10);
  for (const v of visitors) {
    if (v.recordedBy) row(v.recordedBy).registered.push(v.createdAt);
    if (v.quotedBy) row(v.quotedBy).quotes.push(v.quotedBy.at);
    if (v.soldBy && v.sale?.stage === "vente")
      row(v.soldBy).sales.push({ at: v.soldBy.at, amount: v.sale.quote || 0 });
    if (v.sale?.ownerId && !["visite", "vente", "perdu"].includes(v.sale.stage)) {
      const r = row({ id: v.sale.ownerId, name: v.sale.owner });
      r.assigned++;
      if (v.sale.follow && v.sale.follow <= today) r.due++;
    }
  }
  return [...rows.values()];
}
