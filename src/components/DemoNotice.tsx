import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

export function DemoNotice({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      role="note"
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-left text-xs leading-relaxed text-warning",
        className,
      )}
    >
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
