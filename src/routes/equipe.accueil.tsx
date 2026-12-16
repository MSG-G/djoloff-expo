import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { VisitorForm } from "@/components/VisitorForm";
import { useVisitorsStore } from "@/hooks/use-visitors";

export const Route = createFileRoute("/equipe/accueil")({
  head: () => ({
    meta: [
      { title: "Enregistrer un visiteur — Djoloff Expo" },
      {
        name: "description",
        content: "Inscription d’un visiteur par l’équipe d’accueil de Djoloff Expo.",
      },
      { property: "og:title", content: "Enregistrer un visiteur — Djoloff Expo" },
      { property: "og:description", content: "Inscription d’un visiteur par l’équipe d’accueil." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Accueil,
});

function Accueil() {
  const { visitors, activity, actor } = useVisitorsStore();
  const mine = activity.find((a) => a.person.id === actor.id);
  const [lastId, setLastId] = useState<string | null>(null);
  const last = visitors.find((v) => v.id === lastId);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="animate-rise">
        <p className="text-xs uppercase tracking-[0.3em] text-primary">Accueil</p>
        <h1 className="font-display text-4xl font-semibold sm:text-5xl">Enregistrer un visiteur</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Sans Internet, la fiche est gardée sur cet appareil puis synchronisée automatiquement au
          retour de la connexion.
        </p>
      </div>
      <p className="panel text-sm">
        Saisie au nom de <strong>{actor.name}</strong> ·{" "}
        {mine?.registered.filter((d) => d.startsWith(new Date().toISOString().slice(0, 10)))
          .length ?? 0}{" "}
        visiteur(s) enregistré(s) aujourd’hui · {mine?.registered.length ?? 0} au total
      </p>
      {last && (
        <div
          key={last.id}
          role="status"
          className="animate-rise grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-2xl border border-success/40 bg-success/10 p-4"
        >
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-success" aria-hidden />
          <div className="min-w-0 space-y-1.5">
            <p className="font-semibold">
              Fiche {last.reference} enregistrée pour {last.prenom} {last.nom}
            </p>
            <StatusBadge statut={last.statut} simule={last.simule} />
            <p className="text-sm text-muted-foreground">
              Le formulaire est prêt pour le visiteur suivant.
            </p>
          </div>
        </div>
      )}
      <section
        className="glass animate-rise rounded-3xl p-5 sm:p-8"
        style={{ animationDelay: "150ms" }}
      >
        <VisitorForm
          canal="accueil"
          submitLabel="Enregistrer le visiteur"
          consentLabel="Le visiteur accepte de recevoir la confirmation par WhatsApp."
          onSaved={(v) => {
            setLastId(v.id);

            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      </section>
    </div>
  );
}
