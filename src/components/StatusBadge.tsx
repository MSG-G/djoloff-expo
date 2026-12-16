import { STATUT_LABELS, type Statut } from "@/lib/visitors";
import { cn } from "@/lib/utils";

const TONES: Record<Statut, string> = {
  attente_sync: "border-warning/40 bg-warning/12 text-warning",
  attente_envoi: "border-info/40 bg-info/12 text-info",
  envoye: "border-primary/40 bg-primary/12 text-primary",
  livre: "border-success/40 bg-success/12 text-success",
  echec: "border-destructive/40 bg-destructive/12 text-destructive",
  sans_accord: "border-border bg-muted text-muted-foreground",
};

export function StatusBadge({ statut, simule }: { statut: Statut; simule: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
          TONES[statut],
        )}
      >
        <span
          className={cn(
            "size-1.5 rounded-full bg-current",
            (statut === "attente_sync" || statut === "attente_envoi") && "animate-breathe",
          )}
        />
        {STATUT_LABELS[statut]}
      </span>
      {simule && (
        <span className="rounded-full border border-dashed border-muted-foreground/50 px-2 py-0.5 text-[11px] uppercase tracking-wider text-muted-foreground">
          Simulé
        </span>
      )}
    </span>
  );
}
