import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Check } from "lucide-react";
import { Ambiance } from "@/components/Ambiance";
import { Logo } from "@/components/Logo";
import { VisitorForm } from "@/components/VisitorForm";
import { WelcomeIntro } from "@/components/WelcomeIntro";
import { useAutoSync } from "@/hooks/use-visitors";
import { type Visitor } from "@/lib/visitors";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Djoloff Expo — Inscription des visiteurs" },
      {
        name: "description",
        content:
          "Bienvenue à Djoloff Expo. Inscrivez-vous en quelques instants et parlez-nous de votre projet d’ameublement.",
      },
      { property: "og:title", content: "Djoloff Expo — Inscription des visiteurs" },
      {
        property: "og:description",
        content: "Inscrivez-vous à Djoloff Expo et parlez-nous de votre projet d’ameublement.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Merci({ visitor }: { visitor: Visitor }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <span className="animate-rise animate-halo flex size-20 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Check className="size-9" aria-hidden />
      </span>
      <h1
        className="animate-rise mt-8 font-display text-5xl font-semibold sm:text-6xl"
        style={{ animationDelay: "200ms" }}
      >
        Merci pour votre <span className="text-brass">inscription</span>
      </h1>
      <p className="animate-rise mt-4 text-muted-foreground" style={{ animationDelay: "400ms" }}>
        {visitor.prenom}, votre référence de visite est
      </p>
      <p
        className="animate-rise mt-2 rounded-full border border-primary/40 bg-primary/10 px-5 py-2 font-display text-3xl tracking-widest text-primary"
        style={{ animationDelay: "550ms" }}
      >
        {visitor.reference}
      </p>
      <a href="/" className="btn-ghost mt-8">
        Retour à l’accueil
      </a>
    </div>
  );
}

function Index() {
  const [phase, setPhase] = useState<"intro" | "form">("intro");
  const [saved, setSaved] = useState<Visitor | null>(null);
  const endIntro = useCallback(() => setPhase("form"), []);
  useAutoSync();
  useEffect(() => {
    function received(e: Event) {
      const v = (e as CustomEvent<Visitor>).detail;
      setSaved((old) => (old?.id === v.id ? v : old));
    }
    window.addEventListener("expo-saved", received);
    return () => window.removeEventListener("expo-saved", received);
  }, []);

  return (
    <main className="relative isolate min-h-dvh">
      <Ambiance />
      {saved ? (
        saved.statut === "attente_sync" ? (
          <p className="mx-auto max-w-md p-8" role="status">
            Inscription conservée sur cet appareil. Gardez cette page ouverte jusqu’au retour de la
            connexion pour recevoir votre référence.
          </p>
        ) : (
          <Merci visitor={saved} />
        )
      ) : phase === "intro" ? (
        <WelcomeIntro onDone={endIntro} />
      ) : (
        <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 py-6 sm:py-9">
          <header className="animate-rise flex items-center justify-between gap-3 max-sm:flex-col">
            <Logo size="md" />
            <p className="text-center sm:text-right text-xs uppercase tracking-[0.3em] text-muted-foreground">
              Djoloff Expo
              <span className="block font-display text-lg normal-case tracking-normal text-foreground">
                Accueil visiteurs
              </span>
            </p>
          </header>

          <section
            className="visitor-scan glass animate-rise mt-5 rounded-3xl p-5 sm:p-8"
            style={{ animationDelay: "150ms" }}
          >
            <VisitorForm
              canal="qr"
              stepped
              consentLabel="J’accepte de recevoir la confirmation de ma visite par WhatsApp."
              onSaved={setSaved}
            />
          </section>
        </div>
      )}
    </main>
  );
}
