import { useRef, useState, useEffect, Fragment } from "react";
import { useVisitorsStore } from "@/hooks/use-visitors";
import {
  type Visitor,
  stages,
  initialSale,
  formatBudget,
  CANAL_LABELS,
  STATUT_LABELS,
} from "@/lib/visitors";
import { ManualWhatsApp } from "@/components/ManualWhatsApp";
import { StatusBadge } from "@/components/StatusBadge";
import {
  CalendarClock,
  FileCheckCorner,
  Search,
  ArrowUpRight,
  FileText,
  Trash2,
  Download,
  Plus,
  MessageCircle,
  UsersRound,
  UserPlus,
  X,
  Wallet,
} from "lucide-react";
import { mutateVisitor } from "@/lib/visitors-store";
export function VisitorEditor({ v, close }: { v: Visitor; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [dirty, setDirty] = useState(false);
  const { owners, actor, admin, trialActive, remindersReady, configured, settings, visitors } =
    useVisitorsStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stage, setStage] = useState(v.sale?.stage || "nouveau");
  const sale = v.sale || initialSale;
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  async function save(action: "edit" | "delete" | "resend", data = {}) {
    if (
      action === "delete" &&
      !confirm("Supprimer définitivement la fiche " + v.reference + " et son suivi commercial ?")
    )
      return;
    if (
      action === "resend" &&
      !confirm(
        "Envoyer la confirmation WhatsApp à " +
          v.indicatif +
          v.telephone +
          " ? Vérifiez que le message précédent n’a pas déjà été reçu.",
      )
    )
      return;
    setBusy(true);
    try {
      await mutateVisitor(action, v, data);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Opération impossible.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      aria-label="Modifier la fiche"
      className="m-auto max-h-[92dvh] w-[min(94vw,670px)] rounded-3xl text-primary backdrop:bg-primary/50"
    >
      <form
        onChange={() => setDirty(true)}
        onSubmit={(e) => {
          e.preventDefault();
          const { stage, ownerId, follow, remind, note, quote, budget, withdraw, ...contact } =
            Object.fromEntries(new FormData(e.currentTarget));
          save("edit", {
            fields: {
              ...contact,
              budget: budget ? Number(budget) : null,
            },
            sale: {
              stage: v.order ? "vente" : stage,
              ownerId,
              owner: ownerId || sale.ownerId ? "" : sale.owner,
              follow,
              remind: !!remind,
              note,
              quote: quote ? Number(quote) : null,
            },
            withdraw: !!withdraw,
          });
        }}
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-4">
          <div>
            <p className="text-xs font-bold">{v.reference}</p>
            <h2>Fiche visiteur</h2>
          </div>
          <button type="button" disabled={busy} aria-label="Fermer" onClick={close}>
            <X />
          </button>
        </header>
        <div className="mx-5 mt-4 rounded-xl bg-muted p-3 text-sm">
          Saisie par{" "}
          {v.recordedBy?.name ??
            (v.canal === "qr" ? "le visiteur via QR code" : "un auteur non renseigné")}
          {v.quotedBy && (
            <p>
              {"Devis créé par "}
              {v.quotedBy.name}
            </p>
          )}
          {v.soldBy && (
            <p>
              {"Vente enregistrée par "}
              {v.soldBy.name}
            </p>
          )}
        </div>
        <fieldset disabled={busy} className="space-y-5 p-5 text-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Étape
              <select
                name="stage"
                disabled={!!v.order}
                className="field"
                value={stage}
                onChange={(e) => setStage(e.target.value as typeof stage)}
              >
                {Object.entries(stages).map(([k, t]) => (
                  <option value={k} key={k}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {v.document && stage !== "vente"
                ? "Total calculé depuis le devis PDF (FCFA)"
                : "Montant du devis ou de la vente (FCFA)"}
              <input
                className="field"
                name="quote"
                readOnly={!!v.order || (!!v.document && stage !== "vente")}
                type="number"
                min={1}
                max={0xe8d4a51000}
                required={["vente", "devis"].includes(stage)}
                defaultValue={sale.quote ?? ""}
              />
            </label>
            <label>
              Responsable du dossier
              <select name="ownerId" className="field" defaultValue={sale.ownerId ?? ""}>
                <option value="">
                  {sale.owner && !sale.ownerId ? sale.owner + " (ancienne saisie)" : "Non attribué"}
                </option>
                {sale.ownerId && !owners.some((o) => o.id === sale.ownerId) && (
                  <option value={sale.ownerId}>
                    {sale.owner}
                    {" (ancien membre)"}
                  </option>
                )}
                {owners.map((o) => (
                  <option value={o.id} key={o.id}>
                    {o.name}
                    {" · "}
                    {o.id.slice(0, 6)}
                    {o.id === actor.id ? " (moi)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Prochaine relance
              <input type="date" name="follow" className="field" defaultValue={sale.follow} />
            </label>
            <label className="sm:col-span-2">
              <input
                name="remind"
                type="checkbox"
                defaultChecked={sale.remind}
                disabled={
                  !remindersReady ||
                  !v.accordWhatsapp ||
                  v.simule ||
                  stage === "visite" ||
                  stage === "vente" ||
                  stage === "perdu"
                }
              />{" "}
              Le client a demandé une relance WhatsApp automatique à cette date.
              <small className="block">
                {!remindersReady
                  ? "Modèle de relance Meta non configuré ou mode test actif."
                  : !v.accordWhatsapp || v.simule
                    ? "Accord WhatsApp réel requis."
                    : "Envoi le jour prévu entre 9 h et 18 h, heure de Dakar."}
              </small>
              {v.reminder && (
                <small>
                  {"Relance du "}
                  {v.reminder.date}
                  {" · "}
                  {v.reminder.status}
                </small>
              )}
            </label>
            <label className="sm:col-span-2">
              Notes internes
              <textarea className="field" name="note" maxLength={2e3} defaultValue={sale.note} />
            </label>
          </div>
          <h2>Coordonnées et projet</h2>
          <div className="grid grid-cols-2 gap-3">
            {["prenom", "nom", "indicatif", "telephone", "fonction", "budget"].map((k, i) => (
              <label key={k}>
                {["Prénom", "Nom", "Indicatif", "Téléphone", "Profession", "Budget (FCFA)"][i]}
                <input
                  className="field"
                  name={k}
                  required={k !== "budget"}
                  maxLength={k === "fonction" ? 120 : 80}
                  type={k === "budget" ? "number" : "text"}
                  min={1}
                  max={0xe8d4a51000}
                  defaultValue={
                    v[k as "budget" | "prenom" | "nom" | "indicatif" | "telephone" | "fonction"] ??
                    ""
                  }
                />
              </label>
            ))}
            <label className="col-span-2">
              Projet
              <textarea
                className="field"
                name="besoin"
                required={true}
                maxLength={1e3}
                defaultValue={v.besoin}
              />
            </label>
          </div>
          <StatusBadge statut={v.statut} simule={v.simule} />
          {!dirty && visitors.some((item) => item.id === v.id && item.version === v.version) && (
            <ManualWhatsApp visitor={v} />
          )}
          {v.accordWhatsapp && (
            <Fragment>
              <label className="block">
                <input type="checkbox" name="withdraw" />
                {" Retirer l’accord WhatsApp"}
              </label>
              <p className="text-xs">Changer le numéro retire aussi l’accord WhatsApp.</p>
            </Fragment>
          )}
          {admin &&
            !dirty &&
            v.accordWhatsapp &&
            !v.simule &&
            ["attente_envoi", "echec"].includes(v.statut) &&
            !trialActive &&
            configured &&
            !settings.testMode && (
              <button className="btn-ghost" type="button" onClick={() => void save("resend")}>
                Envoyer au numéro enregistré
              </button>
            )}
          {admin && !v.order && (
            <button
              className="flex items-center gap-2 text-destructive"
              type="button"
              onClick={() => void save("delete")}
            >
              <Trash2 size={16} />
              Supprimer la fiche
            </button>
          )}
        </fieldset>
        <footer className="sticky bottom-0 border-t bg-white p-4">
          {error && (
            <p className="mb-2 text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <button disabled={busy} className="btn-brass w-full">
            Enregistrer les modifications
          </button>
        </footer>
      </form>
    </dialog>
  );
}
