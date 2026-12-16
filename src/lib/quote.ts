import type { Visitor } from "./visitors";
import { z } from "zod";
export const linesSchema = z
  .array(
    z.object({
      label: z.string().trim().min(1).max(150),
      quantity: z.number().int().min(1).max(9999),
      price: z.number().int().positive().max(1e12),
    }),
  )
  .min(1)
  .max(40)
  .refine((lines) => total(lines) > 0 && total(lines) <= 1e12);
export type Line = { label: string; quantity: number; price: number };
export type Product = {
  id: string;
  label: string;
  category: string;
  price: number;
  active: number;
  version: number;
  hasPhoto: number;
};
export type Quote = {
  issuer?: string;
  orderNumber?: string;
  shared?: { at: string; by: string; method: "manual" | "meta" };
  number: string;
  revision: number;
  issued: string;
  client: string;
  phone: string;
  author: string;
  contact: string;
  items: Line[];
};
export function total(lines: Line[]) {
  return lines.reduce((sum, item) => sum + item.quantity * item.price, 0);
}
export function amount(n: number) {
  return new Intl.NumberFormat("fr-FR").format(n).replace(/[\u202f\u00a0]/g, " ");
}

export function quoteDestination(v: Visitor) {
  const q = v.document;
  if (
    !q ||
    v.exemple ||
    !v.accordWhatsapp ||
    v.statut === "attente_sync" ||
    q.client !== v.prenom + " " + v.nom ||
    q.phone !== v.indicatif + " " + v.telephone
  )
    return null;
  const phone = v.indicatif.slice(1) + v.telephone;
  if (!/^[1-9][0-9]{6,14}$/.test(phone)) return null;
  const text =
    "Bonjour " +
    v.prenom +
    ", voici votre devis " +
    q.number +
    " de " +
    amount(total(q.items)) +
    " FCFA. Merci pour votre confiance ! — Djoloff Relax";
  return { phone, url: "https://wa.me/" + phone + "?text=" + encodeURIComponent(text) };
}
