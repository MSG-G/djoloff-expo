import { cn } from "@/lib/utils";

export function Logo({
  size = "md",
  className,
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const widths = { sm: "w-20", md: "w-36 sm:w-44", lg: "w-56 sm:w-72" };
  return (
    <span
      className={cn(
        "relative inline-block aspect-[83/53] shrink-0 overflow-hidden mix-blend-multiply",
        widths[size],
        className,
      )}
    >
      <img
        src="/djoloff-relax.jpeg"
        alt="Djoloff Relax"
        width={933}
        height={903}
        fetchPriority="high"
        className="absolute left-[-6%] top-[-19%] w-[112%] max-w-none"
      />
    </span>
  );
}
