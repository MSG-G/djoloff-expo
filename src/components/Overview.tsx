import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { UsersRound, CalendarClock, Wallet, FileCheck2, ArrowUpRight } from "lucide-react";
import { type Visitor, stages, formatBudget } from "@/lib/visitors";

export function Overview({ visitors }: { visitors: Visitor[] }) {
  const [period, setPeriod] = useState(7);
  const today = new Date().toISOString().slice(0, 10);
  const days = Array.from({ length: period }, (_, i) =>
    new Date(Date.now() - (period - 1 - i) * 86400000).toISOString().slice(0, 10),
  );
  const counts = new Map<string, number>();
  for (const v of visitors) {
    const k = v.createdAt.slice(0, 10);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const max = Math.max(1, ...days.map((k) => counts.get(k) || 0));
  const due = visitors.filter(
    (v) =>
      v.sale?.follow &&
      v.sale.follow <= today &&
      !["visite", "vente", "perdu"].includes(v.sale.stage),
  );
  const won = visitors.filter((v) => v.sale?.stage === "vente");
  const stats = [
    ["Visiteurs", visitors.length, UsersRound, "visiteurs"],
    ["Relances dues", due.length, CalendarClock, "suivi"],
    [
      "Devis envoyés",
      visitors.filter((v) => v.sale?.stage === "devis").length,
      FileCheck2,
      "suivi",
    ],
    [
      "Ventes conclues",
      formatBudget(won.reduce((n, v) => n + (v.sale?.quote || 0), 0)),
      Wallet,
      "suivi",
    ],
  ] as const;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map(([label, num, Icon, vue], i) => (
          <Link
            key={label}
            to="/equipe"
            search={{
              vue,
              ...(i === 1 ? { due: true } : i > 1 ? { stage: i === 2 ? "devis" : "vente" } : {}),
            }}
            className={"panel group " + (i === 0 ? "featured" : "")}
          >
            <div className="flex items-center justify-between">
              <Icon size={22} />
              <ArrowUpRight size={17} className="opacity-50 group-hover:opacity-100" />
            </div>
            <strong className="mt-4 block break-words text-xl tracking-tight sm:text-2xl">
              {num}
            </strong>
            <span className="text-sm">{label}</span>
          </Link>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <section className="panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>Inscriptions</h2>
            <select
              className="rounded-lg border p-2 text-xs"
              aria-label="Période des inscriptions"
              value={period}
              onChange={(e) => setPeriod(+e.target.value)}
            >
              {[7, 14, 30].map((n) => (
                <option value={n} key={n}>
                  {n} derniers jours
                </option>
              ))}
            </select>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {counts.get(today) || 0} aujourd’hui ·{" "}
            {days.reduce((n, k) => n + (counts.get(k) || 0), 0)} sur la période
          </p>
          <div className="mt-7 flex h-44 items-end border-b bg-[repeating-linear-gradient(0deg,#e9eff4_0px,#e9eff4_1px,transparent_1px,transparent_25%)]">
            {days.map((k, i) => {
              const n = counts.get(k) || 0;
              const label = k.slice(8) + "/" + k.slice(5, 7);
              return (
                <Link
                  key={k}
                  to="/equipe"
                  search={{ vue: "visiteurs", date: k }}
                  title={label + " · " + n}
                  aria-label={label + " : " + n + " inscriptions"}
                  className="group relative flex h-full min-w-0 flex-1 items-end justify-center"
                >
                  <span
                    style={{ height: n ? Math.round((82 * n) / max) + "%" : "3px" }}
                    className={
                      "relative w-2/3 max-w-10 rounded-t-md group-hover:bg-[var(--sun)] " +
                      (k === today ? "bg-[var(--sun)]" : n ? "bg-primary" : "bg-border")
                    }
                  >
                    {n > 0 && (
                      <span
                        className={
                          "absolute -top-6 left-1/2 -translate-x-1/2 text-xs font-bold " +
                          (period > 14 ? "hidden group-hover:block" : "")
                        }
                      >
                        {n}
                      </span>
                    )}
                  </span>
                  {(i % Math.ceil(period / 6) === 0 || (k === today && period === 7)) && (
                    <span className="absolute -bottom-6 text-[10px] text-muted-foreground">
                      {label}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
          <div className="h-7" />
        </section>
        <section className="panel">
          <h2>Suivi commercial</h2>
          <div className="mt-4 space-y-3">
            {Object.entries(stages).map(([key, label]) => {
              const n = visitors.filter((v) => (v.sale?.stage || "nouveau") === key).length;
              return (
                <Link
                  className="block text-sm hover:underline"
                  key={key}
                  to="/equipe"
                  search={{ vue: "suivi", stage: key }}
                >
                  <span className="flex justify-between">
                    {label}
                    <b>{n}</b>
                  </span>
                  <span className="mt-1 block h-1.5 rounded-full bg-muted">
                    <span
                      className={
                        "block h-full rounded-full " +
                        (key === "vente"
                          ? "bg-success"
                          : key === "devis"
                            ? "bg-[var(--sun)]"
                            : "bg-primary")
                      }
                      style={{ width: (100 * n) / (visitors.length || 1) + "%" }}
                    />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
