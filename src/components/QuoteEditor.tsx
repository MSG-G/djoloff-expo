import { QuoteWhatsApp } from "./QuoteWhatsApp";
import { useRef, useEffect, useState } from "react";
import { Download, Plus, Trash2, X } from "lucide-react";
import type { Visitor } from "@/lib/visitors";
import { linesSchema, amount, total, type Line, type Quote } from "@/lib/quote";
import { issueQuote } from "@/lib/visitors-store";
import { useVisitorsStore } from "@/hooks/use-visitors";
import { downloadQuote } from "@/lib/quote-pdf";

const blank = () => ({ label: "", quantity: 1, price: 0 });
export function QuoteEditor({ visitor: v, close }: { visitor: Visitor; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { visitors, products } = useVisitorsStore();
  const [doc, setDoc] = useState<Quote | undefined>(v.document);
  const [lines, setLines] = useState<Line[]>(v.document?.items ?? [blank()]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const currentVisitor = visitors.find(
    (item) => item.id === v.id && item.document?.number === doc?.number,
  );
  const dirty = JSON.stringify(doc?.items) !== JSON.stringify(lines);
  const sum = total(lines);
  const locked = v.sale?.stage === "vente" && !!doc;
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  function change(i: number, patch: Partial<Line>) {
    setLines((old) => old.map((line, k) => (i === k ? { ...line, ...patch } : line)));
    setError("");
    setMessage("");
  }
  function leave() {
    if (
      !busy &&
      (!dirty ||
        (!doc && lines.length === 1 && !lines[0]?.label && !sum) ||
        confirm("Fermer sans enregistrer vos modifications ?"))
    )
      close();
  }
  async function generate() {
    if (busy) return;
    setError("");
    setMessage("");
    const parsed = linesSchema.safeParse(lines);
    if (!parsed.success) {
      setError(
        "Indiquez une désignation, une quantité entière et des prix en FCFA. Le total doit être compris entre 1 et 1 000 000 000 000 FCFA.",
      );
      return;
    }
    if (v.sale?.stage === "vente" && dirty && v.sale.quote !== sum) {
      setError("Le total doit correspondre au montant de la vente conclue.");
      return;
    }
    setBusy(true);
    let saved = doc;
    try {
      if (!doc || dirty) {
        const current = doc !== v.document ? visitors.find((item) => item.id === v.id) : v;
        if (!current || current.document?.number !== doc?.number)
          throw Error("Rouvrez le dossier pour récupérer sa dernière version.");
        saved = await issueQuote(current, parsed.data);
        setDoc(saved);
        setLines(saved.items);
        setMessage("Devis enregistré dans la fiche.");
      }
      if (saved) await downloadQuote(saved);
    } catch (e) {
      setError(
        saved && (!dirty || saved !== doc)
          ? "Le devis est enregistré. Le téléchargement a échoué, réessayez."
          : e instanceof Error
            ? e.message
            : "Impossible de créer le devis.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      aria-label="Devis PDF"
      className="m-auto max-h-[94dvh] w-[min(96vw,800px)] rounded-3xl text-primary backdrop:bg-primary/50"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void generate();
        }}
      >
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b bg-white p-5">
          <div>
            <p className="text-xs font-bold">{doc?.number ?? v.reference}</p>
            <h2>
              {doc ? "Devis" : "Nouveau devis"} · {v.prenom} {v.nom}
            </h2>
          </div>
          <button type="button" aria-label="Fermer le devis" disabled={busy} onClick={leave}>
            <X />
          </button>
        </header>
        <fieldset className="space-y-4 p-4 text-sm sm:p-6" disabled={busy || locked}>
          {products.some((p) => p.active) && (
            <label className="block font-medium">
              Catalogue
              <select
                className="field"
                value=""
                disabled={lines.length >= 40}
                onChange={(e) => {
                  const p = products.find((a) => a.id === e.target.value);
                  if (!p) return;
                  const item = { label: p.label, price: p.price, quantity: 1 };
                  setLines((old) =>
                    old.at(-1)?.label === "" && !old.at(-1)?.price
                      ? [...old.slice(0, -1), item]
                      : [...old, item],
                  );
                  setMessage("");
                  setError("");
                }}
              >
                <option value="">Ajouter un produit du catalogue…</option>
                {products
                  .filter((p) => p.active)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} · {amount(p.price)} FCFA
                    </option>
                  ))}
              </select>
            </label>
          )}
          {lines.map((line, i) => (
            <div
              key={i}
              className="grid grid-cols-2 items-end gap-3 rounded-xl border bg-muted/50 p-3 sm:grid-cols-[minmax(0,1fr)_80px_136px_112px_40px]"
            >
              <label className="col-span-2 sm:col-span-1">
                Article {i + 1}
                <input
                  className="field"
                  required
                  maxLength={150}
                  placeholder="Ex. Canapé 3 places"
                  value={line.label}
                  onChange={(e) => change(i, { label: e.target.value })}
                />
              </label>
              <label>
                Quantité
                <input
                  className="field"
                  required
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={9999}
                  value={line.quantity || ""}
                  onChange={(e) => change(i, { quantity: +e.target.value })}
                />
              </label>
              <label>
                Prix unitaire (FCFA)
                <input
                  className="field"
                  required
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={1e12}
                  placeholder="0"
                  value={line.price || ""}
                  onChange={(e) => change(i, { price: +e.target.value })}
                />
              </label>
              <strong className="my-auto break-words text-right">
                {amount(line.price * line.quantity)} FCFA
              </strong>
              <button
                type="button"
                disabled={lines.length === 1}
                className="justify-self-end p-2 text-destructive disabled:opacity-30"
                aria-label={"Retirer l’article " + (i + 1)}
                onClick={() => setLines(lines.filter((_, k) => k !== i))}
              >
                <Trash2 size={18} />
              </button>
            </div>
          ))}
          {!locked && (
            <button
              type="button"
              className="btn-ghost"
              disabled={lines.length >= 40}
              onClick={() => setLines([...lines, blank()])}
            >
              <Plus size={17} />
              Ajouter un article
            </button>
          )}
        </fieldset>
        <footer className="sticky bottom-0 space-y-3 border-t bg-white p-4 sm:px-6">
          <div className="flex flex-wrap justify-between gap-2 text-xl font-bold">
            <span>Total</span>
            <output>{amount(sum)} FCFA</output>
          </div>
          <p className="text-xs text-muted-foreground" role="status">
            {message ||
              (locked
                ? "Vente conclue. Le devis reste disponible au téléchargement."
                : dirty
                  ? "Le total sera enregistré sur la fiche. Aucun envoi automatique au client."
                  : "Vous pouvez télécharger ce devis ou modifier les articles pour créer une nouvelle version.")}
          </p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className="btn-brass w-full">
            <Download size={17} />
            {busy
              ? "Préparation…"
              : dirty
                ? "Enregistrer et télécharger le PDF"
                : "Télécharger le PDF"}
          </button>
          {!dirty && doc && currentVisitor && <QuoteWhatsApp visitor={currentVisitor} />}
        </footer>
      </form>
    </dialog>
  );
}
