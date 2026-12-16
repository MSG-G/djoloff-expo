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
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { Catalog, Orders, OrderButton } from "@/components/Commerce";
import { Activity } from "@/components/Activity";
import { Overview } from "@/components/Overview";
import { TeamAccess } from "@/components/TeamAccess";
import { VisitorEditor } from "@/components/VisitorEditor";
import { QuoteEditor } from "@/components/QuoteEditor";
import { QuoteWhatsApp } from "@/components/QuoteWhatsApp";
const searchSchema = z.object({
  agent: z.string().optional(),
  metric: z.string().optional(),
  since: z.string().optional(),
  vue: z.string().optional(),
  stage: z.string().optional(),
  due: z.boolean().optional(),
  q: z.string().optional(),
  canal: z.string().optional(),
  statut: z.string().optional(),
  date: z.string().optional(),
});
export const Route = createFileRoute("/equipe/")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Tableau de bord — Djoloff Expo" },
      {
        name: "description",
        content: "Fiches visiteurs de Djoloff Expo : recherche, filtres et suivi WhatsApp.",
      },
      {
        property: "og:title",
        content: "Tableau de bord — Djoloff Expo",
      },
      {
        property: "og:description",
        content: "Fiches visiteurs de Djoloff Expo.",
      },
      {
        property: "og:type",
        content: "website",
      },
      {
        name: "twitter:card",
        content: "summary",
      },
    ],
  }),
  component: Dashboard,
});
const dateFmt = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
});
const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "");
function Dashboard() {
  const { visitors, admin, trialActive, configured, settings } = useVisitorsStore();
  const search = Route.useSearch();
  const [quoting, setQuoting] = useState<Visitor | null>(null);
  const [selected, setSelected] = useState<Visitor | null>(null);
  const view = search.vue || "";
  const navigate = Route.useNavigate();
  const setFilter = (key: keyof z.infer<typeof searchSchema>, value: string) =>
    navigate({
      to: ".",
      search: (prev) => ({
        ...prev,
        [key]: value || void 0,
      }),
      replace: true,
    });
  const q = norm(search.q ?? "");
  const rows = visitors.filter((v) => {
    if (search.agent) {
      const id = search.agent,
        from = search.since ?? "";
      if (search.metric === "registered") {
        if (v.recordedBy?.id !== id || v.createdAt < from) return false;
      } else if (search.metric === "quotes") {
        if (v.quotedBy?.id !== id || v.quotedBy.at < from) return false;
      } else if (search.metric === "sales") {
        if (v.soldBy?.id !== id || v.soldBy.at < from || v.sale?.stage !== "vente") return false;
      } else if (
        v.sale?.ownerId !== id ||
        ["visite", "vente", "perdu"].includes(v.sale.stage) ||
        (search.metric === "due" &&
          (!v.sale.follow || v.sale.follow > new Date().toISOString().slice(0, 10)))
      )
        return false;
    }
    if (search.stage && (v.sale?.stage ?? "nouveau") !== search.stage) return false;
    if (
      search.due &&
      (!v.sale?.follow ||
        v.sale.follow > new Date().toISOString().slice(0, 10) ||
        ["visite", "vente", "perdu"].includes(v.sale.stage))
    )
      return false;
    if (search.canal && v.canal !== search.canal) return false;
    if (
      search.statut === "simulation"
        ? !v.simule
        : search.statut && (v.statut !== search.statut || v.simule)
    )
      return false;
    if (search.date && localDay(v.createdAt) !== search.date) return false;
    if (!q) return true;
    return [
      `${v.prenom}${v.nom}`,
      `${v.nom}${v.prenom}`,
      `${v.indicatif}${v.telephone}`,
      v.telephone,
      v.reference,
      v.recordedBy?.name ?? "",
      v.quotedBy?.name ?? "",
      v.sale?.owner ?? "",
      v.besoin,
    ].some((s) => norm(s).includes(q));
  });
  const hasFilter = Boolean(
    search.agent ||
    search.stage ||
    search.due ||
    search.q ||
    search.canal ||
    search.statut ||
    search.date,
  );
  if (view === "catalogue") return <Catalog />;
  if (view === "commandes") return <Orders />;
  if (view === "activite") return <Activity />;
  if (view === "membres") return admin ? <TeamAccess /> : <p>Accès réservé aux administrateurs.</p>;
  const title =
    view === "suivi"
      ? "Suivi commercial"
      : view === "messages"
        ? "WhatsApp Business"
        : view === "visiteurs"
          ? "Visiteurs"
          : "Tableau de bord";
  const visible = view ? rows : rows.slice(0, 5);
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-[0.2em] text-muted-foreground">
            Djoloff Relax
          </p>
          <h1 className="font-display text-4xl font-semibold sm:text-5xl">{title}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {view && (
            <button
              disabled={!rows.length}
              className="btn-ghost"
              onClick={async () => {
                try {
                  const { default: write } = await import("write-excel-file/browser");
                  await write([
                    [
                      "Référence",
                      "Inscription (UTC)",
                      "Prénom",
                      "Nom",
                      "Téléphone",
                      "Fonction",
                      "Projet",
                      "Budget FCFA",
                      "Canal",
                      "Accord WhatsApp",
                      "Statut",
                      "Simulation",
                      "Étape",
                      "Montant devis ou vente FCFA",
                      "Saisie par",
                      "Devis créé par",
                      "Vente enregistrée par",
                      "Responsable du dossier",
                      "Relance",
                      "Notes",
                    ],
                    ...rows.map((v) => [
                      v.reference,
                      v.createdAt,
                      v.prenom,
                      v.nom,
                      v.indicatif + v.telephone,
                      v.fonction,
                      v.besoin,
                      v.budget,
                      CANAL_LABELS[v.canal],
                      v.accordWhatsapp ? "Oui" : "Non",
                      STATUT_LABELS[v.statut],
                      v.simule ? "Oui" : "Non",
                      stages[v.sale?.stage ?? "nouveau"],
                      v.sale?.quote ?? null,
                      v.recordedBy?.name ?? (v.canal === "qr" ? "QR code" : ""),
                      v.quotedBy?.name ?? "",
                      v.soldBy?.name ?? "",
                      v.sale?.owner ?? "",
                      v.sale?.follow ?? "",
                      v.sale?.note ?? "",
                    ]),
                  ]).toFile("djoloff-visiteurs.xlsx");
                } catch {
                  window.alert("Export impossible. Réessayez.");
                }
              }}
            >
              Exporter Excel
            </button>
          )}
          <Link className="btn-brass" to="/equipe/accueil">
            <UserPlus size={17} />
            Enregistrer un visiteur
          </Link>
        </div>
      </header>
      {search.agent && (
        <Link
          className="inline-block text-sm underline"
          to="/equipe"
          search={{
            vue: "activite",
          }}
        >
          ← Retour à l’activité
        </Link>
      )}
      {!view && <Overview visitors={visitors} />}
      {view === "suivi" && (
        <section className="panel grid gap-4 sm:grid-cols-3">
          {[
            ["Budgets renseignés", rows.reduce((n, v) => n + (v.budget ?? 0), 0)],
            [
              "Devis en cours",
              rows.reduce(
                (n, v) =>
                  n +
                  (v.sale?.stage === "devis" || v.sale?.stage === "prepare"
                    ? (v.sale.quote ?? 0)
                    : 0),
                0,
              ),
            ],
            [
              "Ventes conclues",
              rows.reduce((n, v) => n + (v.sale?.stage === "vente" ? (v.sale.quote ?? 0) : 0), 0),
            ],
          ].map(([label, total]) => (
            <div key={label}>
              <p className="text-sm text-muted-foreground">{label}</p>
              <strong className="text-xl">{formatBudget(Number(total))}</strong>
            </div>
          ))}
          <Link
            className="text-sm underline"
            to="/equipe"
            search={{
              vue: "suivi",
              due: true,
            }}
          >
            Afficher les relances dues
          </Link>
        </section>
      )}
      {view === "messages" && (
        <section className="panel space-y-3">
          <h2>
            {settings.testMode
              ? "Simulation active"
              : trialActive
                ? configured
                  ? "Essai Meta · Un seul numéro autorisé"
                  : "Essai Meta · Jeton requis"
                : configured
                  ? "Envoi automatique configuré"
                  : "Envoi manuel disponible"}
          </h2>
          <p className="text-sm text-muted-foreground">
            Cliquez sur « Envoyer sur WhatsApp », relisez le message et confirmez dans WhatsApp. Les
            envois manuels ne modifient pas le statut automatique. Les simulations sont exclues des
            totaux d’envoi et de livraison.
          </p>
          <div className="flex flex-wrap gap-2">
            {["attente_envoi", "envoye", "livre", "echec", "sans_accord"].map((k) => (
              <button className="btn-ghost" onClick={() => setFilter("statut", k)} key={k}>
                {STATUT_LABELS[k as keyof typeof STATUT_LABELS]}
                {" · "}
                {visitors.filter((v) => v.statut === k && !v.simule).length}
              </button>
            ))}
          </div>
          {admin && (
            <Link to="/equipe/reglages" className="inline-block underline">
              Configurer WhatsApp Business
            </Link>
          )}
        </section>
      )}
      <section className="panel">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2>
            {view
              ? (search.due ? "Relances dues" : "Résultats") + " (" + rows.length + ")"
              : "Dernières inscriptions"}
          </h2>
          {!view ? (
            <Link
              to="/equipe"
              search={{
                vue: "visiteurs",
              }}
              className="text-sm font-semibold underline"
            >
              Voir tout
            </Link>
          ) : (
            hasFilter && (
              <Link
                to="/equipe"
                search={{
                  vue: view,
                }}
                className="flex items-center gap-1 text-sm"
              >
                <X size={14} />
                Effacer les filtres
              </Link>
            )
          )}
        </div>
        {view && (
          <div className="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
            <label className="relative block">
              <span className="sr-only">Rechercher par nom, numéro ou référence</span>
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden={true}
              />
              <input
                className="field pl-10"
                type="search"
                placeholder="Nom, projet, responsable…"
                value={search.q ?? ""}
                onChange={(e) => setFilter("q", e.target.value)}
              />
            </label>
            <input
              aria-label="Date d’inscription"
              className="field"
              type="date"
              value={search.date ?? ""}
              onChange={(e) => setFilter("date", e.target.value)}
            />
            <select
              aria-label="Canal d’inscription"
              className="field"
              value={search.canal ?? ""}
              onChange={(e) => setFilter("canal", e.target.value)}
            >
              <option value="">Tous les canaux</option>
              {Object.keys(CANAL_LABELS).map((c) => (
                <option value={c} key={c}>
                  {CANAL_LABELS[c as keyof typeof CANAL_LABELS]}
                </option>
              ))}
            </select>
            <select
              aria-label="Statut WhatsApp"
              className="field"
              value={search.statut ?? ""}
              onChange={(e) => setFilter("statut", e.target.value)}
            >
              <option value="">Tous les statuts</option>
              <option value="simulation">Simulation</option>
              {Object.keys(STATUT_LABELS).map((s) => (
                <option value={s} key={s}>
                  {STATUT_LABELS[s as keyof typeof STATUT_LABELS]}
                </option>
              ))}
            </select>
            <select
              className="field"
              aria-label="Étape commerciale"
              value={search.stage ?? ""}
              onChange={(e) => setFilter("stage", e.target.value)}
            >
              <option value="">Toutes les étapes</option>
              {Object.entries(stages).map(([k, t]) => (
                <option value={k} key={k}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        )}
        {!visible.length ? (
          <div className="rounded-xl bg-muted px-3 py-10 text-center text-sm">
            {hasFilter
              ? "Aucune fiche ne correspond aux filtres."
              : "Aucune inscription pour le moment."}
          </div>
        ) : (
          <Fragment>
            <div className="office-row hidden text-xs font-semibold text-muted-foreground lg:grid">
              <span>Visiteur</span>
              <span>Projet et budget</span>
              <span>Suivi commercial</span>
              <span>WhatsApp</span>
            </div>
            {visible.map((v) => (
              <div
                className="office-row grid relative w-full border-t text-left text-sm hover:bg-muted"
                key={v.id}
              >
                <span>
                  <b className="block">
                    {v.prenom} {v.nom}
                  </b>
                  {v.indicatif} {v.telephone}
                  <small className="block">
                    {v.reference}
                    {" · "}
                    {dateFmt.format(new Date(v.createdAt))}
                    {" ·"} {CANAL_LABELS[v.canal]}
                  </small>
                </span>
                <span>
                  <span className="line-clamp-2">{v.besoin}</span>
                  {v.sale?.stage !== "visite" && <small>{formatBudget(v.budget)}</small>}
                </span>
                <span>
                  <b>{stages[v.sale?.stage ?? "nouveau"]}</b>
                  {v.sale?.quote && <small className="block">{formatBudget(v.sale.quote)}</small>}
                  <small className="block">
                    {v.sale?.owner && "Responsable · " + v.sale.owner}
                  </small>
                  {v.recordedBy && (
                    <small className="block">
                      {"Saisie · "}
                      {v.recordedBy.name}
                    </small>
                  )}
                  {v.sale?.follow && (
                    <small className="block">
                      {"Relance · "}
                      {v.sale.follow.split("-").reverse().join("/")}
                    </small>
                  )}
                </span>
                <span>
                  <StatusBadge statut={v.statut} simule={v.simule} />
                  <button
                    type="button"
                    onClick={() => setSelected(v)}
                    disabled={v.statut === "attente_sync"}
                    className="mt-2 block text-xs font-semibold underline after:absolute after:inset-0"
                  >
                    {v.statut === "attente_sync" ? "Synchronisation…" : "Ouvrir la fiche"}
                  </button>
                  {view === "suivi" && v.statut !== "attente_sync" && (
                    <button
                      type="button"
                      className="relative z-[1] mt-2 inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-white"
                      onClick={() => setQuoting(v)}
                    >
                      <FileText size={15} />
                      {v.document ? "Devis PDF" : "Créer un devis PDF"}
                    </button>
                  )}
                  {view === "suivi" && v.document ? (
                    <Fragment>
                      <QuoteWhatsApp visitor={v} />
                      <OrderButton v={v} />
                    </Fragment>
                  ) : (
                    <ManualWhatsApp visitor={v} />
                  )}
                </span>
              </div>
            ))}
          </Fragment>
        )}
      </section>
      {quoting && <QuoteEditor visitor={quoting} close={() => setQuoting(null)} />}
      {selected && <VisitorEditor v={selected} close={() => setSelected(null)} />}
    </div>
  );
}
