import { useState } from "react";
import { Package, Download, Plus, DatabaseBackup } from "lucide-react";
import { useVisitorsStore } from "@/hooks/use-visitors";
import { post, refresh } from "@/lib/visitors-store";
import { amount, total, type Product } from "@/lib/quote";
import type { Visitor } from "@/lib/visitors";
import { downloadQuote } from "@/lib/quote-pdf";

function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(path: string, data: unknown, done?: () => void) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await post(path, data);
      if (!response.ok)
        throw Error(
          response.status === 409
            ? "Dossier modifié ou opération incompatible. Vérifiez les informations avant de réessayer."
            : "Enregistrement impossible. Vérifiez vos données et vos droits.",
        );
      done?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connexion interrompue.");
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  return {
    run,
    busy,
    alert: error ? (
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    ) : null,
  };
}
export function Backup() {
  const { backup } = useVisitorsStore(),
    { busy, run, alert } = useAction();
  return (
    <section className="glass rounded-3xl p-6 space-y-3">
      <h2 className="flex gap-3 items-center text-2xl">
        <DatabaseBackup /> Sauvegardes locales
      </h2>
      <p>
        Une copie de la base toutes les heures lorsque le serveur est actif. Conservation horaire
        sur 24 h puis quotidienne sur 30 jours.
      </p>
      {backup?.error && (
        <p className="text-destructive" role="alert">
          Échec de la sauvegarde. Vérifiez le dossier et l’espace disponible.
        </p>
      )}
      <p className="font-semibold">
        Dernière copie vérifiée ·{" "}
        {backup?.last ? new Date(backup.last).toLocaleString("fr-FR") : "Aucune"}
      </p>
      <p className="text-sm break-all">{backup?.folder}</p>
      <button type="button" className="btn-brass" disabled={busy} onClick={() => run("backup", {})}>
        Sauvegarder maintenant
      </button>
      {alert}
    </section>
  );
}

async function resize(file: File) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 800 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  const data = c.toDataURL("image/jpeg", 0.75);
  if (data.length > 350000) throw Error();
  return data;
}
const photoUrl = (p: Product) => "/api/expo/photo?id=" + p.id + "&v=" + p.version;
function ProductForm({ p, close }: { p: Product | null; close: () => void }) {
  const { run, alert, busy } = useAction();
  const [photo, setPhoto] = useState<string | null>(),
    [loading, setLoading] = useState(false),
    [problem, setProblem] = useState(false);
  const preview = photo === undefined && p?.hasPhoto ? photoUrl(p) : photo;
  return (
    <form
      className="glass p-5 rounded-3xl grid gap-4 md:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void run(
          "product",
          {
            id: p?.id,
            version: p?.version ?? 0,
            label: f.get("label"),
            category: f.get("category"),
            price: Number(f.get("price")),
            active: f.has("active"),
            photo,
          },
          close,
        );
      }}
    >
      <label>
        Nom du produit
        <input className="field" name="label" maxLength={150} required defaultValue={p?.label} />
      </label>
      <label>
        Catégorie
        <input
          className="field"
          name="category"
          placeholder="Ex. Salon"
          required
          maxLength={60}
          defaultValue={p?.category}
        />
      </label>
      <label>
        Prix unitaire (FCFA)
        <input
          className="field"
          type="number"
          name="price"
          min={1}
          max={1e12}
          required
          defaultValue={p?.price}
        />
      </label>
      <label>
        Photo
        <input
          type="file"
          accept="image/jpeg,image/webp,image/png"
          className="field"
          disabled={loading}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setLoading(true);
            setProblem(false);
            try {
              setPhoto(await resize(file));
            } catch {
              setProblem(true);
            } finally {
              setLoading(false);
            }
          }}
        />
      </label>
      {preview && (
        <div>
          <img src={preview} className="h-24 rounded-xl" alt="Aperçu" />
          <button type="button" className="underline" onClick={() => setPhoto(null)}>
            Retirer la photo
          </button>
        </div>
      )}
      {problem && <p role="alert">Choisissez une image plus petite au format JPEG, PNG ou WebP.</p>}
      <label>
        <input type="checkbox" name="active" defaultChecked={p ? !!p.active : true} /> Disponible
        dans les devis
      </label>
      <div className="flex flex-wrap gap-3 md:col-span-2">
        <button className="btn-brass" disabled={loading || problem || busy}>
          Enregistrer le produit
        </button>
        <button type="button" className="btn-ghost" onClick={close}>
          Annuler
        </button>
      </div>
      {alert}
    </form>
  );
}
export function Catalog() {
  const { products, admin } = useVisitorsStore();
  const [editing, setEditing] = useState<Product | null>(),
    [search, setSearch] = useState("");
  const items = products.filter(
    (p) =>
      (admin || p.active) &&
      (p.label + " " + p.category).toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div className="space-y-5">
      <header className="flex justify-between gap-3 items-center flex-wrap">
        <h1 className="font-display text-4xl">Catalogue</h1>
        {admin && (
          <button className="btn-brass" onClick={() => setEditing(null)}>
            <Plus size={16} />
            Ajouter un produit
          </button>
        )}
      </header>
      {editing !== undefined && (
        <ProductForm key={editing?.id ?? "add"} p={editing} close={() => setEditing(undefined)} />
      )}
      <input
        type="search"
        className="field"
        placeholder="Rechercher un produit ou une catégorie"
        aria-label="Rechercher un produit"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((p) => (
          <article key={p.id} className="glass rounded-3xl overflow-hidden">
            {p.hasPhoto ? (
              <img
                src={photoUrl(p)}
                alt={p.label}
                loading="lazy"
                className="w-full h-44 object-contain bg-white"
              />
            ) : (
              <div className="grid place-items-center h-36 bg-primary/5">
                <Package size={40} strokeWidth={1.25} />
              </div>
            )}
            <div className="p-5 space-y-2 break-words">
              <p className="text-xs uppercase tracking-widest">
                {p.category}
                {!p.active ? " · Archivé" : ""}
              </p>
              <h2 className="font-display text-2xl">{p.label}</h2>
              <strong className="block">{amount(p.price)} FCFA</strong>
              {admin && (
                <button
                  className="btn-ghost"
                  onClick={() => {
                    setEditing(p);
                    window.scrollTo(0, 0);
                  }}
                >
                  Modifier
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {!items.length && (
        <p>
          Aucun produit à afficher. Les produits disponibles apparaîtront dans l’éditeur de devis.
        </p>
      )}
    </div>
  );
}
export function OrderButton({ v }: { v: Visitor }) {
  const { run, busy, alert } = useAction();
  const q = v.document;
  if (!q || v.exemple || v.sale?.stage === "perdu") return null;
  return v.order ? (
    <strong className="block mt-2">{v.order.number}</strong>
  ) : (
    <div className="relative z-10 mt-2">
      <button
        type="button"
        className="btn-brass"
        disabled={busy}
        onClick={() => {
          if (
            confirm(
              "Confirmer la commande de " +
                q.client +
                " pour " +
                amount(total(q.items)) +
                " FCFA ? La vente sera enregistrée et le devis verrouillé.",
            )
          )
            void run("trade", { id: v.id, version: v.version, number: q.number, action: "order" });
        }}
      >
        Créer une commande
      </button>
      {alert}
    </div>
  );
}
function Order({ v }: { v: Visitor }) {
  const q = v.document!,
    o = v.order!,
    invoice = o.invoice;
  const { run, busy, alert } = useAction();
  const [draft, setDraft] = useState(false),
    [failure, setFailure] = useState(false);
  function apply(action: string, message: string, issuer?: string) {
    if (
      confirm(
        message + " · " + o.number + " · " + q.client + " · " + amount(total(q.items)) + " FCFA",
      )
    )
      void run("trade", { action, id: v.id, version: v.version, number: q.number, issuer });
  }
  return (
    <article className="glass rounded-3xl p-5 space-y-4 break-words">
      <header className="flex flex-wrap justify-between gap-2">
        <div>
          <p className="text-sm">
            {o.number} · {new Date(o.created.at).toLocaleDateString("fr-FR")} · {o.created.name}
          </p>
          <h2 className="text-2xl font-display">{q.client}</h2>
          {q.phone}
        </div>
        <strong className="text-lg">{amount(total(q.items))} FCFA</strong>
      </header>
      <details>
        <summary className="cursor-pointer">
          {q.number} · Articles ({q.items.length})
        </summary>
        {q.items.map((l, i) => (
          <p key={i}>
            {l.quantity} × {l.label} · {amount(l.quantity * l.price)} FCFA
          </p>
        ))}
      </details>
      <p className="text-sm font-semibold">
        {o.delivered ? "Livrée par " + o.delivered.name : "À livrer"} ·{" "}
        {o.paid
          ? "Paiement enregistré par " + o.paid.name
          : invoice
            ? "Paiement en attente"
            : "À facturer"}
      </p>
      <fieldset disabled={busy} className="flex flex-wrap gap-3">
        {!o.delivered && (
          <button
            className="btn-ghost"
            onClick={() => apply("deliver", "Confirmer la livraison ?")}
          >
            Marquer livrée
          </button>
        )}
        {!invoice && !o.delivered && (
          <button className="btn-ghost" onClick={() => apply("cancel", "Annuler cette commande ?")}>
            Annuler la commande
          </button>
        )}
        {invoice ? (
          <>
            <button
              className="btn-brass"
              onClick={() => {
                setFailure(false);
                void downloadQuote(invoice).catch(() => setFailure(true));
              }}
            >
              <Download size={16} />
              {invoice.number} · PDF
            </button>
            {!o.paid && (
              <button
                className="btn-ghost"
                onClick={() => apply("pay", "Confirmer le règlement intégral ?")}
              >
                Marquer payée
              </button>
            )}
          </>
        ) : (
          <button className="btn-brass" onClick={() => setDraft(!draft)}>
            {draft ? "Fermer" : "Créer la facture"}
          </button>
        )}
      </fieldset>
      {draft && !invoice && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            apply(
              "invoice",
              "Émettre définitivement la facture sans recalcul de taxe ?",
              String(new FormData(e.currentTarget).get("issuer")),
            );
          }}
        >
          <label>
            Coordonnées et mentions de facturation de Djoloff Relax
            <textarea
              name="issuer"
              className="field"
              required
              maxLength={400}
              placeholder="Raison sociale, adresse, identifiants, conditions de paiement…"
            />
          </label>
          <p>Le montant du devis est repris tel quel. Aucun calcul de TVA.</p>
          <button className="btn-brass" disabled={busy}>
            Émettre la facture
          </button>
        </form>
      )}
      {failure && <p role="alert">Téléchargement impossible. Réessayez.</p>}
      {alert}
    </article>
  );
}
export function Orders() {
  const { visitors } = useVisitorsStore();
  const [filter, setFilter] = useState(""),
    [query, setQuery] = useState("");
  const list = visitors.filter(
    (v) =>
      v.order &&
      v.document &&
      (!filter ||
        (filter === "deliver"
          ? !v.order.delivered
          : filter === "issue"
            ? !v.order.invoice
            : filter === "pay"
              ? v.order.invoice && !v.order.paid
              : v.order.paid)) &&
      [v.document.client, v.order.number, v.order.invoice?.number, v.document.phone]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <div className="space-y-5">
      <h1 className="font-display text-4xl">Commandes et factures</h1>
      <div className="grid sm:grid-cols-2 gap-3">
        <input
          className="field"
          aria-label="Rechercher une commande"
          placeholder="Client, téléphone ou référence"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          className="field"
          aria-label="Filtrer les commandes"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">Toutes les commandes</option>
          <option value="deliver">À livrer</option>
          <option value="issue">À facturer</option>
          <option value="pay">À encaisser</option>
          <option value="paid">Payées</option>
        </select>
      </div>
      {list.map((v) => (
        <Order key={v.id} v={v} />
      ))}
      {!list.length && (
        <p>
          Aucune commande à afficher. Dans Suivi commercial, ouvrez un devis enregistré pour créer
          une commande.
        </p>
      )}
    </div>
  );
}
