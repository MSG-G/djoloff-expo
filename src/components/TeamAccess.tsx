import { useState } from "react";
import { useVisitorsStore } from "@/hooks/use-visitors";
import { post, refresh } from "@/lib/visitors-store";

export function TeamAccess() {
  const { members, mailReady } = useVisitorsStore();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  async function change(action: "allow" | "revoke", address: string) {
    if (
      action === "revoke" &&
      !window.confirm("Retirer l’accès de " + address + " et fermer ses sessions ?")
    )
      return;
    setBusy(true);
    try {
      const r = await post(action, { email: address });
      if (!r.ok) throw Error();
      await refresh();
      if (action === "allow") setEmail("");
      setMessage(
        action === "allow"
          ? "Adresse autorisée. Le membre peut maintenant choisir « Inscription » sur la page de connexion."
          : "Accès retiré.",
      );
    } catch {
      setMessage("Modification impossible. Vérifiez l’adresse et votre session.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="glass space-y-4 rounded-3xl p-5 sm:p-7">
      <h2 className="font-display text-2xl font-semibold">Accès de l’équipe</h2>
      <p className="text-sm text-muted-foreground">
        Chaque membre de l’équipe peut enregistrer les visiteurs, modifier et exporter les fiches,
        suivre les devis et conclure des ventes. Seuls les administrateurs gèrent les accès, les
        suppressions, les réglages et le suivi collectif.
      </p>
      {!mailReady && (
        <p className="text-sm text-warning">
          Envoi des codes indisponible. Configurez la messagerie sur le serveur.
        </p>
      )}
      <form
        className="flex flex-wrap gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void change("allow", email);
        }}
      >
        <input
          className="field min-w-0 flex-1 basis-60"
          aria-label="Adresse à autoriser"
          placeholder="Adresse e-mail du membre"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          required
        />

        <button disabled={busy} className="btn-brass">
          Autoriser
        </button>
      </form>
      <p role="status" className="text-sm">
        {message}
      </p>
      {members.map((m) => (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t py-3 text-sm"
          key={m.email}
        >
          <span className="break-all">
            {m.email} · {m.name || "Inscription en attente"}
            <strong className="block">
              {m.isPrimary === 1 ? "Administrateur principal" : "Équipe"}
            </strong>
          </span>
          {m.isPrimary !== 1 && (
            <button
              disabled={busy}
              className="text-destructive"
              onClick={() => change("revoke", m.email)}
            >
              Retirer l’accès
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
