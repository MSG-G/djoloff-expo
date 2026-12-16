import type { Quote } from "./quote";
import { z } from "zod";

export const SITE_URL = "https://djoloffexpo.com";

export type Canal = "qr" | "accueil";
export type Statut =
  "attente_sync" | "attente_envoi" | "envoye" | "livre" | "echec" | "sans_accord";

export const STATUT_LABELS: Record<Statut, string> = {
  attente_sync: "En attente de synchronisation",
  attente_envoi: "En attente d’envoi",
  envoye: "Envoyé",
  livre: "Livré",
  echec: "Échec",
  sans_accord: "Sans accord WhatsApp",
};

export const CANAL_LABELS: Record<Canal, string> = {
  qr: "QR code",
  accueil: "Accueil",
};

export const INDICATIFS = [
  { code: "+221", pays: "Sénégal" },
  { code: "+220", pays: "Gambie" },
  { code: "+222", pays: "Mauritanie" },
  { code: "+223", pays: "Mali" },
  { code: "+224", pays: "Guinée" },
  { code: "+225", pays: "Côte d’Ivoire" },
  { code: "+212", pays: "Maroc" },
  { code: "+33", pays: "France" },
  { code: "+1", pays: "États-Unis / Canada" },
] as const;

export const FREE_VISIT = "Visite libre";
export const visitorInputSchema = z.object({
  nom: z.string().trim().min(1, "Indiquez le nom").max(80, "80 caractères maximum"),
  prenom: z.string().trim().min(1, "Indiquez le prénom").max(80, "80 caractères maximum"),
  indicatif: z
    .string()
    .trim()
    .regex(/^\+\d{1,4}$/, "Indicatif invalide (ex. +221)"),
  telephone: z
    .string()
    .transform((v) => v.replace(/[\s.\-()]/g, ""))
    .pipe(z.string().regex(/^\d{6,12}$/, "Numéro WhatsApp invalide")),
  fonction: z
    .string()
    .trim()
    .min(1, "Indiquez la fonction ou profession")
    .max(120, "120 caractères maximum"),
  besoin: z
    .string()
    .trim()
    .min(1, "Décrivez le besoin ou projet")
    .max(1000, "1000 caractères maximum"),
  budget: z.number().int().positive("Budget invalide").max(1e12, "Budget invalide").nullable(),
  accordWhatsapp: z.boolean(),
  visitOnly: z.literal(true).optional(),
});

export type VisitorInput = z.infer<typeof visitorInputSchema>;

export const stages = {
  visite: FREE_VISIT,
  nouveau: "À contacter",
  contact: "Contacté",
  interesse: "Intéressé",
  prepare: "Devis créé",
  devis: "Devis envoyé",
  vente: "Vente conclue",
  perdu: "Sans suite",
};
export const saleSchema = z.object({
  stage: z.enum([
    "visite",
    "nouveau",
    "contact",
    "interesse",
    "prepare",
    "devis",
    "vente",
    "perdu",
  ]),
  quote: z.number().int().positive().max(1e12).nullable(),
  note: z.string().trim().max(2000),
  remind: z.boolean().optional(),
  follow: z.union([z.literal(""), z.iso.date()]),
  ownerId: z.string().max(64).optional(),
  owner: z.string().trim().max(80),
});
export type Sale = z.infer<typeof saleSchema>;
export const initialSale: Sale = { stage: "nouveau", quote: null, note: "", follow: "", owner: "" };
export type Agent = { id: string; name: string };
export interface Visitor extends VisitorInput {
  reminder?: { date: string; status: string };
  document?: Quote;
  order?: {
    number: string;
    created: Agent & { at: string };
    previous: Sale["stage"];
    invoice?: Quote;
    paid?: Agent & { at: string };
    delivered?: Agent & { at: string };
  };

  recordedBy?: Agent;
  quotedBy?: Agent & { at: string };
  soldBy?: Agent & { at: string };

  sale?: Sale;
  version?: number;

  /** Identifiant généré par le formulaire : une même fiche n'est jamais enregistrée deux fois. */
  id: string;
  reference: string;
  createdAt: string;
  canal: Canal;
  statut: Statut;
  /** Vrai quand le statut WhatsApp vient du mode test et non d'un envoi réel. */
  simule: boolean;
  /** Fiche d'exemple fournie avec la démo. */
  exemple: boolean;
}

export interface Settings {
  formUrl: string;
  phoneNumberId: string;
  templateName: string;
  templateLang: string;
  numeroCommercial: string;
  testMode: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  formUrl: "",
  phoneNumberId: "",
  templateName: "djoloff_expo_confirmation",
  templateLang: "fr",
  numeroCommercial: "",
  testMode: false,
};

export interface StoreState {
  visitors: Visitor[];
  counter: number;
  settings: Settings;
}

export function formatReference(n: number): string {
  return `EXPO-${String(n).padStart(4, "0")}`;
}

/** Statut d'une fiche une fois arrivée dans la base. */
export function resolveStatus(
  accordWhatsapp: boolean,
  testMode: boolean,
): { statut: Statut; simule: boolean } {
  if (!accordWhatsapp) return { statut: "sans_accord", simule: false };
  if (testMode) return { statut: "envoye", simule: true };
  return { statut: "attente_envoi", simule: false };
}

export function registerVisitor(
  state: StoreState,
  entry: VisitorInput & { id: string; canal: Canal },
  ctx: { online: boolean; now: Date },
): { state: StoreState; visitor: Visitor; created: boolean } {
  const existing = state.visitors.find((v) => v.id === entry.id);
  if (existing) return { state, visitor: existing, created: false };

  const counter = state.counter + 1;
  const resolved = ctx.online
    ? resolveStatus(entry.accordWhatsapp, state.settings.testMode)
    : { statut: "attente_sync" as const, simule: false };
  const visitor: Visitor = {
    ...entry,
    ...(entry.visitOnly
      ? { besoin: FREE_VISIT, budget: null, sale: { ...initialSale, stage: "visite" as const } }
      : {}),
    reference: formatReference(counter),
    createdAt: ctx.now.toISOString(),
    statut: resolved.statut,
    simule: resolved.simule,
    exemple: false,
  };
  return {
    state: { ...state, counter, visitors: [visitor, ...state.visitors] },
    visitor,
    created: true,
  };
}

/** Fait avancer les fiches hors ligne. Rejouer la synchronisation ne change plus rien. */
export function syncPending(state: StoreState): StoreState {
  if (!state.visitors.some((v) => v.statut === "attente_sync")) return state;
  return {
    ...state,
    visitors: state.visitors.map((v) =>
      v.statut === "attente_sync"
        ? { ...v, ...resolveStatus(v.accordWhatsapp, state.settings.testMode) }
        : v,
    ),
  };
}

export function formatBudget(budget: number | null): string {
  if (budget === null) return "À définir";
  return `${new Intl.NumberFormat("fr-FR").format(budget)} FCFA`;
}

export function buildWhatsappMessage(
  v: { prenom: string; besoin: string; reference: string },
  numeroCommercial: string,
): string {
  return [
    `Bonjour ${v.prenom} 👋`,
    "Merci pour votre visite à Djoloff Expo !",
    "",
    v.besoin === FREE_VISIT
      ? "Votre visite a bien été enregistrée."
      : `Nous avons bien enregistré votre demande concernant ${v.besoin}.`,
    `Votre référence de visite est ${v.reference}.`,
    "",
    numeroCommercial.trim()
      ? `Pour parler à un conseiller ou demander un devis, contactez Djoloff Relax au ${numeroCommercial.trim()}.`
      : "Pour parler à un conseiller ou demander un devis, répondez directement à ce message.",
    "",
    `Djoloff Expo · ${SITE_URL}.`,
    "",
    "À bientôt,",
    "L’équipe Djoloff Relax Ameublement",
  ].join("\n");
}

export function manualWhatsAppUrl(v: Visitor, numeroCommercial: string) {
  if (
    !v.accordWhatsapp ||
    v.exemple ||
    !(v.statut === "attente_envoi" || v.statut === "echec" || (v.statut === "envoye" && v.simule))
  )
    return null;
  const phone = v.indicatif.slice(1) + v.telephone;
  if (!/^[1-9][0-9]{6,14}$/.test(phone)) return null;
  return (
    "https://wa.me/" +
    phone +
    "?text=" +
    encodeURIComponent(buildWhatsappMessage(v, numeroCommercial))
  );
}
