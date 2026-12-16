import { createFileRoute, Link } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { Ambiance } from "@/components/Ambiance";
import { Logo } from "@/components/Logo";

export const Route = createFileRoute("/connexion")({
  head: () => ({
    meta: [
      { title: "Connexion équipe — Djoloff Expo" },
      { name: "description", content: "Accès réservé à l’équipe Djoloff Relax." },
      { property: "og:title", content: "Connexion équipe — Djoloff Expo" },
      { property: "og:description", content: "Accès réservé à l’équipe Djoloff Relax." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Connexion,
});

import { useState } from "react";
import { post } from "@/lib/visitors-store";
type Mode = "email-login" | "signup" | "login";
function Connexion() {
  const [mode, setMode] = useState<Mode>("email-login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [needName, setNeedName] = useState(false);
  const [verify, setVerify] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [welcome, setWelcome] = useState<{ name: string; sent: boolean } | null>(null);
  function select(next: Mode) {
    setMode(next);
    setNeedName(false);
    setVerify(false);
    setError("");
  }
  async function submit(form: HTMLFormElement) {
    setBusy(true);
    setError("");
    try {
      const r = await post(verify ? "verify" : mode, {
        ...Object.fromEntries(new FormData(form)),
        email,
      });
      if (r.status === 422) {
        setNeedName(true);
        setError("Indiquez votre prénom pour terminer la création du compte.");
        return;
      }
      if (!r.ok) {
        setError(
          r.status === 429
            ? "Patientez une minute avant de réessayer."
            : r.status === 503
              ? mode === "login"
                ? "Compte administrateur à configurer."
                : "L’envoi des codes n’est pas encore configuré. Contactez l’administrateur."
              : r.status === 502
                ? "Impossible d’envoyer le code. Réessayez."
                : verify
                  ? "Code incorrect ou expiré. Après cinq essais, demandez un nouveau code."
                  : mode === "login"
                    ? "Adresse ou mot de passe incorrect."
                    : "Vérifiez votre prénom et votre adresse e-mail.",
        );
        return;
      }
      if (verify || mode === "login") {
        const data = await r.json();
        if (data.first) setWelcome(data);
        else window.location.replace("/equipe");
      } else setVerify(true);
    } catch {
      setError("Serveur inaccessible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center px-4 py-10">
      <Ambiance dim />
      <section className="glass animate-rise w-full max-w-md rounded-3xl p-6 sm:p-9">
        <div className="flex justify-center">
          <Logo size="md" />
        </div>
        {welcome ? (
          <div className="mt-6 space-y-5 text-center" role="status">
            <h1 className="font-display text-4xl font-semibold">Bienvenue, {welcome.name} !</h1>
            <p>Votre compte est actif. Toute l’équipe Djoloff Relax vous souhaite la bienvenue !</p>
            {!welcome.sent && (
              <p className="text-sm text-warning">
                L’e-mail de bienvenue n’a pas pu être envoyé. Votre accès reste actif.
              </p>
            )}
            <a href="/equipe" className="btn-brass w-full">
              Accéder au tableau de bord
            </a>
          </div>
        ) : (
          <>
            <h1 className="mt-5 text-center font-display text-4xl font-semibold">
              {verify
                ? "Vérifiez votre e-mail"
                : mode === "login"
                  ? "Administration"
                  : "Espace équipe"}
            </h1>
            {!verify && mode !== "login" && (
              <div className="mt-5 flex rounded-full bg-muted p-1">
                {(["email-login", "signup"] as const).map((m) => (
                  <button
                    key={m}
                    disabled={busy}
                    aria-pressed={mode === m}
                    onClick={() => select(m)}
                    className="min-h-11 flex-1 rounded-full text-sm font-semibold aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                  >
                    {m === "signup" ? "Inscription" : "Connexion"}
                  </button>
                ))}
              </div>
            )}
            <form
              key={verify ? "verify" : mode}
              className="mt-5 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void submit(e.currentTarget);
              }}
            >
              {verify ? (
                <>
                  <p className="break-words text-sm text-muted-foreground">
                    Saisissez le code reçu à l’adresse <strong>{email}</strong>. Il reste valable 10
                    minutes. Seules les adresses autorisées par votre responsable reçoivent un code.
                  </p>
                  <label className="block text-sm">
                    Code à 6 chiffres
                    <input
                      name="code"
                      className="field mt-2 text-center text-xl tracking-[0.4em]"
                      required
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                    />
                  </label>
                  {needName && (
                    <label className="block text-sm">
                      Prénom
                      <input
                        name="name"
                        className="field mt-2"
                        required
                        maxLength={60}
                        autoComplete="given-name"
                      />
                    </label>
                  )}{" "}
                </>
              ) : (
                <>
                  {mode === "signup" && (
                    <>
                      <p className="text-sm text-muted-foreground">
                        Utilisez l’adresse autorisée par votre responsable Djoloff Relax.
                      </p>
                      <label className="block text-sm">
                        Prénom
                        <input
                          className="field mt-2"
                          name="name"
                          autoComplete="given-name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          maxLength={60}
                          required
                        />
                      </label>
                    </>
                  )}
                  <label className="block text-sm">
                    Adresse e-mail
                    <input
                      id="email"
                      className="field mt-2"
                      type="email"
                      autoComplete="username"
                      value={email}
                      disabled={busy}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </label>
                  {mode === "login" && (
                    <label className="block text-sm">
                      Mot de passe
                      <input
                        id="mdp"
                        type="password"
                        className="field mt-2"
                        name="password"
                        autoComplete="current-password"
                        required
                      />
                    </label>
                  )}
                </>
              )}
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <button className="btn-brass w-full" type="submit" disabled={busy}>
                <Lock className="size-4" aria-hidden />
                {busy
                  ? "Veuillez patienter…"
                  : verify
                    ? mode === "signup"
                      ? "Créer mon compte"
                      : "Valider le code"
                    : mode === "login"
                      ? "Se connecter"
                      : "Recevoir mon code"}
              </button>
            </form>
            {!verify && mode !== "login" && (
              <button
                type="button"
                className="mt-4 w-full text-sm font-semibold text-primary"
                disabled={busy}
                onClick={() => {
                  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
                    setError("Saisissez d’abord votre adresse e-mail.");
                    return;
                  }
                  setError("");
                  setVerify(true);
                }}
              >
                J’ai déjà un code
              </button>
            )}
            <button
              className="mt-5 w-full text-center text-sm font-medium text-primary underline underline-offset-4"
              disabled={busy}
              onClick={() => select(verify ? mode : mode === "login" ? "email-login" : "login")}
            >
              {verify
                ? "Modifier l’adresse ou demander un nouveau code"
                : mode === "login"
                  ? "Retour à l’espace équipe"
                  : "Accès administrateur"}
            </button>
            <Link to="/" className="mt-5 block text-center text-xs text-muted-foreground">
              ← Formulaire visiteurs
            </Link>
          </>
        )}
      </section>
    </main>
  );
}
