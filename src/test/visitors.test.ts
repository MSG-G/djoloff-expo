import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  formatReference,
  manualWhatsAppUrl,
  registerVisitor,
  syncPending,
  type StoreState,
} from "@/lib/visitors";

const base: StoreState = { visitors: [], counter: 41, settings: DEFAULT_SETTINGS };
const entry = {
  id: "fiche-1",
  canal: "accueil" as const,
  nom: "Ndiaye",
  prenom: "Awa",
  indicatif: "+221",
  telephone: "770000001",
  fonction: "Architecte",
  besoin: "Salon",
  budget: null,
  accordWhatsapp: true,
};
const online = { online: true, now: new Date("2026-12-15T10:00:00Z") };
const offline = { ...online, online: false };

describe("fiches visiteurs", () => {
  it("génère une référence au format EXPO-0042", () => {
    expect(formatReference(42)).toBe("EXPO-0042");
    expect(registerVisitor(base, entry, online).visitor.reference).toBe("EXPO-0042");
  });

  it("n'enregistre qu'une fiche en cas de double clic", () => {
    const first = registerVisitor(base, entry, online);
    const second = registerVisitor(first.state, entry, online);
    expect(second.created).toBe(false);
    expect(second.state.visitors).toHaveLength(1);
    expect(second.visitor.reference).toBe(first.visitor.reference);
  });

  it("inscrit le visiteur sans accord, sans prévoir de message", () => {
    const { visitor } = registerVisitor(base, { ...entry, accordWhatsapp: false }, online);
    expect(visitor.statut).toBe("sans_accord");
  });

  it("met la fiche en attente d'envoi quand l'accord est donné", () => {
    expect(registerVisitor(base, entry, online).visitor.statut).toBe("attente_envoi");
  });

  it("garde la fiche hors ligne puis la synchronise une seule fois", () => {
    const saved = registerVisitor(base, entry, offline);
    expect(saved.visitor.statut).toBe("attente_sync");
    const synced = syncPending(saved.state);
    expect(synced.visitors[0]?.statut).toBe("attente_envoi");
    expect(syncPending(synced)).toBe(synced);
    expect(synced.visitors).toHaveLength(1);
  });

  it("identifie les envois simulés du mode test", () => {
    const state = { ...base, settings: { ...DEFAULT_SETTINGS, testMode: true } };
    const { visitor } = registerVisitor(state, entry, online);
    expect(visitor.statut).toBe("envoye");
    expect(visitor.simule).toBe(true);
  });
});

it("prépare un message manuel uniquement avec accord, sans simuler une livraison", () => {
  const v = registerVisitor(base, { ...entry, besoin: "Table & canapé #1" }, online).visitor;
  const url = new URL(manualWhatsAppUrl(v, "")!);
  expect(url.pathname).toBe("/221770000001");
  const text = url.searchParams.get("text");
  expect(text).toContain("Bonjour Awa");
  expect(text).toContain("Table & canapé #1");
  expect(text).toContain(v.reference);
  expect(text).not.toContain("[Numéro commercial]");
  expect(manualWhatsAppUrl({ ...v, accordWhatsapp: false }, "")).toBeNull();
  for (const statut of ["livre", "envoye", "attente_sync", "sans_accord"] as const)
    expect(manualWhatsAppUrl({ ...v, statut }, "")).toBeNull();
  expect(manualWhatsAppUrl({ ...v, statut: "echec" }, "+221 77")).toContain("%2B221");
  expect(v.statut).toBe("attente_envoi");
});

it("enregistre une visite libre sans budget ni projet et conserve les inscriptions classiques", () => {
  const v = registerVisitor(
    base,
    { ...entry, canal: "qr", visitOnly: true, budget: 100000 },
    online,
  ).visitor;
  expect(v.besoin).toBe("Visite libre");
  expect(v.budget).toBeNull();
  expect(v.sale?.stage).toBe("visite");
  expect(v.sale?.follow).toBe("");
  expect(registerVisitor(base, entry, online).visitor.besoin).toBe("Salon");
});
