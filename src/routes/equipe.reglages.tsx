import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Download } from "lucide-react";
import { Backup } from "@/components/Commerce";
import { useVisitorsStore } from "@/hooks/use-visitors";
import { buildWhatsappMessage, type Settings } from "@/lib/visitors";
import { saveSettings } from "@/lib/visitors-store";
export const Route = createFileRoute("/equipe/reglages")({
  head: () => ({
    meta: [
      { title: "Réglages — Djoloff Expo" },
      {
        name: "description",
        content: "QR code du formulaire et réglages WhatsApp Business de Djoloff Expo.",
      },
      {
        property: "og:description",
        content: "QR code du formulaire et réglages WhatsApp Business.",
      },
    ],
  }),
  component: Reglages,
});
function isHttpUrl(value: string) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}
function Reglages() {
  const { settings: current, trialActive, trialPhone, configured, admin } = useVisitorsStore();
  const [draft, setDraft] = useState<Settings | null>(null);
  const settings = draft ?? current;
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  function updateSettings(patch: Partial<Settings>) {
    setDraft({
      ...settings,
      ...patch,
    });
    setNotice("");
  }
  const [origin, setOrigin] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => setOrigin(`${window.location.origin}/`), []);
  const url = settings.formUrl.trim() || origin;
  const valid = isHttpUrl(url);
  useEffect(() => {
    let cancelled = false;
    setQr(null);
    if (!valid) return;
    import("qrcode").then(async (QR) => {
      const data = await QR.toDataURL(url, {
        width: 1024,
        margin: 3,
        errorCorrectionLevel: "H",
        color: {
          dark: "#003460",
          light: "#ffffff",
        },
      });
      if (!cancelled) setQr(data);
    });
    return () => {
      cancelled = true;
    };
  }, [url, valid]);
  if (!admin) return <p>Réglages réservés aux administrateurs.</p>;
  const text = (
    key: keyof Omit<Settings, "testMode">,
    label: string,
    placeholder: string,
    max = 120,
  ) => (
    <div className="min-w-0">
      <label htmlFor={key} className="mb-1.5 block text-sm text-muted-foreground">
        {label}
      </label>
      <input
        id={key}
        className="field"
        maxLength={max}
        placeholder={placeholder}
        value={settings[key]}
        onChange={(e) =>
          updateSettings({
            [key]: e.target.value,
          })
        }
      />
    </div>
  );
  return (
    <div className="space-y-6">
      <div className="animate-rise">
        <p className="text-xs uppercase tracking-[0.3em] text-primary">Réglages</p>
        <h1 className="font-display text-4xl font-semibold sm:text-5xl">QR code et WhatsApp</h1>
      </div>
      <Backup />
      <div className="grid gap-6 lg:grid-cols-2">
        <section
          className="glass animate-rise space-y-4 rounded-3xl p-5 sm:p-7"
          style={{
            animationDelay: "100ms",
          }}
        >
          <h2 className="font-display text-2xl font-semibold">QR code du formulaire</h2>
          <div>
            <label htmlFor="formUrl" className="mb-1.5 block text-sm text-muted-foreground">
              Adresse publique du formulaire
            </label>
            <input
              id="formUrl"
              className="field"
              type="url"
              inputMode="url"
              maxLength={300}
              placeholder={origin || "https://…"}
              value={settings.formUrl}
              onChange={(e) =>
                updateSettings({
                  formUrl: e.target.value,
                })
              }
              aria-invalid={!valid && url !== ""}
            />
            <p className="mt-1.5 text-xs text-muted-foreground">
              Laissez vide pour utiliser l’adresse actuelle. Après publication, indiquez ici
              l’adresse définitive avant d’imprimer.
            </p>
          </div>
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-foreground/5 p-5">
            {qr ? (
              <img
                src={qr}
                alt={`QR code vers ${url}`}
                width={1024}
                height={1024}
                className="animate-rise size-56 rounded-xl"
              />
            ) : (
              <div className="flex size-56 items-center justify-center rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                {valid || url === "" ? "Génération…" : "Adresse invalide"}
              </div>
            )}
            <p className="max-w-full truncate text-xs text-muted-foreground">{url}</p>
            {qr && (
              <a href={qr} download="qr-djoloff-expo.png" className="btn-brass">
                <Download className="size-4" aria-hidden={true} />
                {" Télécharger en PNG"}
              </a>
            )}
          </div>
        </section>
        <section
          className="glass animate-rise space-y-4 rounded-3xl p-5 sm:p-7"
          style={{
            animationDelay: "200ms",
          }}
        >
          <h2 className="font-display text-2xl font-semibold">WhatsApp Business</h2>
          {trialActive && (
            <p className="rounded-xl bg-white p-4">
              Essai Meta · Hello World · Seul le +{trialPhone} peut recevoir un message après
              inscription avec accord WhatsApp. Un envoi maximum par minute. La simulation bloque
              les envois. Les paramètres de production ci-dessous sont ignorés pendant l’essai.
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {text("phoneNumberId", "Identifiant du numéro expéditeur", "Ex. 123456789012345", 40)}
            {text("numeroCommercial", "Numéro commercial Djoloff Relax", "+221 …", 30)}
            {text("templateName", "Nom du modèle", "djoloff_expo_confirmation", 80)}
            {text("templateLang", "Langue du modèle", "fr", 10)}
          </div>
          <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-xl border border-border bg-foreground/5 p-4">
            <input
              type="checkbox"
              className="mt-0.5 size-5 accent-primary"
              checked={settings.testMode}
              onChange={(e) =>
                updateSettings({
                  testMode: e.target.checked,
                })
              }
            />
            <span className="text-sm">
              Mode test
              <span className="block text-xs text-muted-foreground">
                Les nouvelles fiches avec accord passent à « Envoyé » avec la mention « Simulé ».
                Aucun WhatsApp n’est réellement envoyé.
              </span>
            </span>
          </label>
          <div>
            <p className="mb-1.5 text-sm text-muted-foreground">
              Aperçu du modèle à soumettre à Meta
            </p>
            <pre className="whitespace-pre-wrap rounded-2xl rounded-tl-sm border border-success/25 bg-success/10 p-4 font-sans text-sm leading-relaxed">
              {buildWhatsappMessage(
                {
                  prenom: "[Prénom]",
                  besoin: "[Besoin]",
                  reference: "[Référence]",
                },
                settings.numeroCommercial,
              )}
            </pre>
          </div>
        </section>
      </div>
      <p>
        {trialActive
          ? configured
            ? "Jeton de test présent. Sa validité sera vérifiée à l’envoi."
            : "Jeton de test absent. Aucun envoi automatique."
          : configured
            ? "Connexion Meta configurée sur le serveur."
            : "Envoi réel inactif. Vérifiez les paramètres Meta et les variables serveur."}
      </p>
      <button
        className="btn-brass"
        disabled={!admin || !draft || busy || !valid}
        onClick={async () => {
          setBusy(true);
          try {
            await saveSettings(settings);
            setDraft((prev) => (prev === settings ? null : prev));
            setNotice("Réglages enregistrés.");
          } catch {
            setNotice("Échec. Vérifiez les champs et la connexion.");
          } finally {
            setBusy(false);
          }
        }}
      >
        Enregistrer les réglages
      </button>
      <p role="status">{notice}</p>
    </div>
  );
}
