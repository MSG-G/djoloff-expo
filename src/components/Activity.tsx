import { useState } from "react";
import { useVisitorsStore } from "@/hooks/use-visitors";
import { formatBudget } from "@/lib/visitors";
import { Link } from "@tanstack/react-router";

export function Activity() {
  const { actor, activity, admin, visitors } = useVisitorsStore();
  const [ranking, setRanking] = useState("amount");
  const [days, setDays] = useState(0);
  const start = days ? new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10) : "";
  const rows = activity
    .map((r) => ({
      ...r,
      registered: r.registered.filter((d) => d >= start).length,
      quotes: r.quotes.filter((d) => d >= start).length,
      sales: r.sales.filter((s) => s.at >= start),
    }))
    .map((r) => ({
      ...r,
      amount: r.sales.reduce((sum, x) => sum + x.amount, 0),
      count: r.sales.length,
    }))
    .sort((a, b) =>
      ranking === "amount"
        ? b.amount - a.amount
        : ranking === "count"
          ? b.count - a.count
          : ranking === "quotes"
            ? b.quotes - a.quotes
            : b.registered - a.registered,
    );
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl font-semibold">
          {admin ? "Activité de l’équipe" : "Mon activité"}
        </h1>
        {admin && (
          <select
            aria-label="Classement"
            className="rounded-xl border bg-white p-3 text-sm"
            value={ranking}
            onChange={(e) => setRanking(e.target.value)}
          >
            <option value="amount">Classement · Montant des ventes</option>
            <option value="count">Nombre de ventes</option>
            <option value="quotes">Devis créés</option>
            <option value="registered">Visiteurs saisis</option>
          </select>
        )}
        <select
          aria-label="Période"
          className="rounded-xl border bg-white p-3 text-sm"
          value={days}
          onChange={(e) => setDays(+e.target.value)}
        >
          <option value={0}>Depuis le début</option>
          <option value={1}>Aujourd’hui</option>
          <option value={7}>7 derniers jours</option>
          <option value={30}>30 derniers jours</option>
        </select>
      </header>
      <section className="panel overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-muted-foreground">
              {[
                "Membre",
                "Visiteurs saisis",
                "Devis créés",
                "Ventes",
                "Montant des ventes",
                "Dossiers actifs¹",
                "Relances dues¹",
              ].map((t) => (
                <th key={t} className="px-3 pb-4">
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, index) => (
              <tr className="border-t" key={r.person.id}>
                <th className="p-3">
                  {admin && index + 1 + ". "}
                  {r.person.name}
                  {r.person.id === actor.id && " (vous)"}
                  <small className="block font-normal text-muted-foreground">
                    {r.person.id.slice(0, 6)}
                  </small>
                </th>
                {[
                  r.registered,
                  r.quotes,
                  r.sales.length,
                  formatBudget(r.sales.reduce((s, a) => s + a.amount, 0)),
                  r.assigned,
                  r.due,
                ].map((value, i) => (
                  <td key={i} className="whitespace-nowrap p-3">
                    <Link
                      className="font-semibold underline underline-offset-4"
                      to="/equipe"
                      search={{
                        vue: "suivi",
                        agent: r.person.id,
                        metric: ["registered", "quotes", "sales", "sales", "assigned", "due"][i]!,
                        since: i < 4 ? start : "",
                      }}
                    >
                      {value}
                    </Link>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="text-sm text-muted-foreground">
        ¹ Les dossiers actifs et relances reflètent les affectations actuelles. Un devis est compté
        au premier montant enregistré avant la vente. Les modifications ne le comptent pas deux
        fois. Les fiches supprimées sont exclues.
      </p>
      {admin && (
        <p className="text-sm">
          Sur la période, {visitors.filter((v) => v.canal === "qr" && v.createdAt >= start).length}{" "}
          inscriptions par QR code et{" "}
          {
            visitors.filter(
              (v) =>
                v.canal === "accueil" &&
                !v.recordedBy &&
                v.createdAt >= start &&
                v.statut !== "attente_sync",
            ).length
          }{" "}
          saisies sans auteur connu.
        </p>
      )}
    </div>
  );
}
