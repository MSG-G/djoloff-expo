import { logout } from "@/lib/visitors-store";
import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import {
  Package,
  ShoppingBag,
  ChartColumn,
  LayoutDashboard,
  UsersRound,
  BriefcaseBusiness,
  MessageCircle,
  UserRoundCog,
  Settings,
  UserPlus,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { useState } from "react";
import { Logo } from "@/components/Logo";
import { useAutoSync, useVisitorsStore } from "@/hooks/use-visitors";

export const Route = createFileRoute("/equipe")({
  head: () => ({
    links: [
      { rel: "manifest", href: "/equipe.webmanifest" },
      { rel: "apple-touch-icon", href: "/favicon.png" },
    ],
    meta: [{ name: "robots", content: "noindex" }],
  }),
  component: EquipeLayout,
});
const pages = [
  ["", "Tableau de bord", LayoutDashboard],
  ["visiteurs", "Visiteurs", UsersRound],
  ["suivi", "Suivi commercial", BriefcaseBusiness],
  ["catalogue", "Catalogue", Package],
  ["commandes", "Commandes et factures", ShoppingBag],
  ["activite", "Mon activité", ChartColumn],
  ["messages", "WhatsApp", MessageCircle],
  ["membres", "Utilisateurs", UserRoundCog],
] as const;
function EquipeLayout() {
  const online = useAutoSync(true);
  const { actor, visitors, loaded, error, admin, primary } = useVisitorsStore();
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  const view = new URLSearchParams(loc.searchStr).get("vue") || "";
  const home = loc.pathname.replace(/\/$/, "") === "/equipe";
  if (!loaded) return <main className="p-8">{error || "Vérification de la session…"}</main>;

  const pending = visitors.filter((v) => v.statut === "attente_sync").length;
  const role = primary ? "Administrateur principal" : admin ? "Administrateur local" : "Équipe";
  return (
    <div className="office min-h-dvh lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="sticky top-0 z-30 flex flex-col bg-primary text-white lg:h-dvh lg:overflow-y-auto">
        <div className="flex items-center justify-between bg-white px-5 py-2 text-primary lg:justify-center lg:py-5">
          <Logo size="sm" className="lg:w-36" />
          <span className="font-display text-xl font-semibold lg:hidden">Djoloff Expo</span>
          <button
            className="p-2 lg:hidden"
            aria-label="Menu"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
        <nav
          onClick={() => setMenu(false)}
          className={(menu ? "flex" : "hidden") + " flex-1 flex-col gap-1 p-4 lg:flex"}
          aria-label="Espace équipe"
        >
          <p className="px-3 py-4 text-xs font-bold uppercase tracking-[.22em] text-white/70">
            Djoloff Expo
          </p>
          {pages.map(([id, title, Icon]) =>
            id === "membres" && !admin ? null : (
              <Link
                key={id}
                to="/equipe"
                search={id ? { vue: id } : {}}
                className={"office-link " + (home && view === id ? "selected" : "")}
              >
                <Icon size={19} />
                {id === "activite" && admin ? "Activité de l’équipe" : title}
              </Link>
            ),
          )}
          <Link
            to="/equipe/accueil"
            className="office-link"
            activeProps={{ className: "selected" }}
          >
            <UserPlus size={19} />
            Nouvelle inscription
          </Link>
          {admin && (
            <Link
              to="/equipe/reglages"
              className="office-link"
              activeProps={{ className: "selected" }}
            >
              <Settings size={19} />
              Réglages
            </Link>
          )}
          <div className="mt-auto pt-8">
            <p className="border-t border-white/20 px-3 pt-5 text-sm font-semibold text-[var(--sun)]">
              {role}
            </p>
            <button className="office-link mt-2 w-full" onClick={logout}>
              <LogOut size={18} />
              Déconnexion
            </button>
          </div>
        </nav>
      </aside>
      <main className="mx-auto w-full min-w-0 max-w-[1500px] px-4 pb-10 sm:px-7 xl:px-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b py-4 text-xs font-medium text-muted-foreground">
          <span className="break-words">
            <strong className="text-sm text-primary">Bonjour, {actor.name} !</strong> · {role}
          </span>
          <span className="flex items-center gap-2">
            <i
              className={"size-2 rounded-full " + (online && !error ? "bg-success" : "bg-warning")}
            />
            {online && !error ? "En ligne" : "Hors ligne"}
            {pending > 0 && " · " + pending + " en attente"}
          </span>
        </div>
        {error && <p role="alert">{error}</p>}
        <Outlet />
      </main>
    </div>
  );
}
