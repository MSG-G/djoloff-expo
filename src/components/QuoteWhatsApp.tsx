import { useEffect, useRef, useState } from "react";
import { MessageCircle, X } from "lucide-react";
import { useVisitorsStore } from "@/hooks/use-visitors";
import { mutateVisitor } from "@/lib/visitors-store";
import type { Visitor } from "@/lib/visitors";
import { quoteDestination, total, amount } from "@/lib/quote";
import { quoteFile } from "@/lib/quote-pdf";

export function QuoteWhatsApp({ visitor: v }: { visitor: Visitor }) {
  const [open, setOpen] = useState<Visitor | null>(null);
  const q = v.document;
  if (!q) return null;
  if (q.shared)
    return (
      <small className="mt-2 block">
        Devis {q.shared.method === "meta" ? "accepté par Meta" : "envoyé manuellement"} ·{" "}
        {q.shared.by} · {new Date(q.shared.at).toLocaleDateString("fr-FR")}
      </small>
    );
  if (!quoteDestination(v))
    return (
      <small className="mt-2 block">
        {v.accordWhatsapp
          ? "Actualisez les coordonnées du devis avant le partage."
          : "Partage désactivé sans accord WhatsApp."}
      </small>
    );
  return (
    <>
      <button className="manual-wa" type="button" onClick={() => setOpen(v)}>
        <MessageCircle size={16} />
        Envoyer le devis sur WhatsApp
      </button>
      {open && <Share visitor={open} close={() => setOpen(null)} />}
    </>
  );
}
function Share({ visitor: v, close }: { visitor: Visitor; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { visitors, quoteReady, error: offline } = useVisitorsStore();
  const [file, setFile] = useState<File>();
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fallback, setFallback] = useState(false);
  const q = v.document!;
  const target = quoteDestination(v)!;
  const fresh =
    !offline &&
    visitors.some(
      (item) =>
        item.id === v.id &&
        item.version === v.version &&
        item.document?.number === q.number &&
        quoteDestination(item),
    );
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    let ignore = false;
    if (!quoteReady)
      quoteFile(q)
        .then((f) => {
          if (!ignore) setFile(f);
        })
        .catch(() => setError("PDF indisponible. Fermez puis réessayez."));
    return () => {
      ignore = true;
      d.close();
    };
  }, [q, quoteReady]);
  const native =
    file &&
    !fallback &&
    navigator.canShare?.({ files: [file] }) &&
    typeof navigator.share === "function";
  async function send() {
    if (!ok || busy || !fresh) return;
    setBusy(true);
    setError("");
    try {
      if (quoteReady || attempted) {
        await mutateVisitor(quoteReady ? "send-quote" : "confirm-quote", v, {
          number: q.number,
          requested: true,
        });
        close();
      } else if (file) {
        if (native) await navigator.share({ files: [file], title: q.number });
        else {
          const link = document.createElement("a");
          link.href = URL.createObjectURL(file);
          link.download = file.name;
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 60000);
          window.open(target.url, "_blank", "noopener,noreferrer");
        }
        setAttempted(true);
      }
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      if (native && !attempted) {
        setFallback(true);
        setError("Partage indisponible. Téléchargez le PDF pour le joindre dans WhatsApp.");
      } else setError(e instanceof Error ? e.message : "Envoi impossible.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={ref}
      aria-label="Partager le devis"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      className="m-auto w-[min(92vw,460px)] space-y-4 rounded-3xl p-5 text-left text-sm text-primary backdrop:bg-primary/50"
    >
      <header className="flex items-center justify-between">
        <h2>Devis WhatsApp</h2>
        <button type="button" disabled={busy} aria-label="Fermer le partage" onClick={close}>
          <X />
        </button>
      </header>
      <div className="rounded-xl bg-muted p-4">
        <b className="block">
          {q.client} · {q.phone}
        </b>
        {q.number}.pdf · {amount(total(q.items))} FCFA
      </div>
      <p>
        {attempted
          ? "Confirmez uniquement après avoir envoyé le PDF au bon destinataire dans WhatsApp."
          : quoteReady
            ? "Le PDF sera envoyé par WhatsApp Business au numéro indiqué."
            : !file
              ? "Préparation du PDF…"
              : native
                ? "Choisissez WhatsApp dans le menu de partage, puis sélectionnez ce client et vérifiez son numéro."
                : "Le PDF sera téléchargé et la conversation du client s’ouvrira. Dans WhatsApp, choisissez Joindre → Document et sélectionnez le PDF téléchargé."}
      </p>
      {!attempted && (
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-0.5 size-5 shrink-0"
            checked={ok}
            disabled={busy}
            onChange={(e) => setOk(e.target.checked)}
          />
          Le client a demandé ce devis sur WhatsApp et j’ai vérifié le numéro.
        </label>
      )}
      {attempted && (
        <a href={target.url} target="_blank" rel="noreferrer" className="block underline">
          Ouvrir la conversation du client
        </a>
      )}
      {(error || !fresh) && (
        <p role="alert" className="text-destructive">
          {error || "Fiche modifiée ou connexion interrompue. Rouvrez le devis."}
        </p>
      )}
      <button
        type="button"
        className="manual-wa w-full disabled:opacity-50"
        disabled={busy || !ok || !fresh || (!quoteReady && !file)}
        onClick={send}
      >
        {busy
          ? "Veuillez patienter…"
          : attempted
            ? "Je confirme avoir envoyé le PDF"
            : quoteReady
              ? "Envoyer le PDF au client"
              : native
                ? "Partager le PDF"
                : "Télécharger et ouvrir WhatsApp"}
      </button>
      {attempted && (
        <button
          type="button"
          disabled={busy}
          className="w-full underline"
          onClick={() => setAttempted(false)}
        >
          Recommencer le partage
        </button>
      )}
    </dialog>
  );
}
