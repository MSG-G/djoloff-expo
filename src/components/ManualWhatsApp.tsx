import { MessageCircle } from "lucide-react";
import { manualWhatsAppUrl, type Visitor } from "@/lib/visitors";
import { useVisitorsStore } from "@/hooks/use-visitors";

export function ManualWhatsApp({ visitor }: { visitor: Visitor }) {
  const { settings, error } = useVisitorsStore();
  const url = manualWhatsAppUrl(visitor, settings.numeroCommercial);
  if (!url || error) return null;
  return (
    <button
      type="button"
      className="manual-wa"
      aria-label={"Envoyer sur WhatsApp à " + visitor.prenom + " " + visitor.nom}
      onClick={() => {
        if (
          settings.testMode &&
          !window.confirm(
            "Le mode test concerne les envois automatiques. Cette conversation WhatsApp sera réelle. Continuer ?",
          )
        )
          return;
        window.open(url, "_blank", "noopener,noreferrer");
      }}
    >
      <MessageCircle size={17} aria-hidden />
      Envoyer sur WhatsApp
    </button>
  );
}
