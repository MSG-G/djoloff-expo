import type { Quote, Line, Product } from "./quote";
import type { activity } from "./activity.server";
import {
  DEFAULT_SETTINGS,
  type Agent,
  type Settings,
  type Visitor,
  type StoreState,
  type VisitorInput,
  type Canal,
} from "./visitors";
type Entry = VisitorInput & { id: string; canal: Canal; agentId?: string };
type Snapshot = StoreState & {
  products: Product[];
  backup?: { last: string; folder: string; error: boolean };
  actor: Agent;
  owners: Agent[];
  activity: ReturnType<typeof activity>;
  admin: boolean;
  primary: boolean;
  members: { email: string; name: string | null; isPrimary: number }[];
  mailReady: boolean;
  loaded: boolean;
  remindersReady: boolean;
  quoteReady: boolean;
  configured: boolean;
  trialActive: boolean;
  trialPhone?: string;
  error: string;
};
const empty: Snapshot = {
  trialActive: false,
  products: [],
  actor: {
    name: "",
    id: "",
  },
  owners: [],
  activity: [],
  admin: false,
  primary: false,
  members: [],
  mailReady: false,
  visitors: [],
  counter: 0,
  settings: DEFAULT_SETTINGS,
  loaded: false,
  remindersReady: false,
  quoteReady: false,
  configured: false,
  error: "",
};
let cache = empty;
const listeners = new Set<() => void>();
export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const getSnapshot = () => cache;
export const getServerSnapshot = () => empty;
function publish(next: Snapshot) {
  cache = next;
  listeners.forEach((fn) => fn());
}
const prefix = "djoloff:pending:";
function pending(): (Visitor & { agentId?: string })[] {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(prefix))
      .map((k) => JSON.parse(localStorage.getItem(k)!));
  } catch {
    return [];
  }
}
export async function post(path: string, data: unknown) {
  return fetch("/api/expo/" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Expo": "1",
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(
      ["verify", "signup", "email-login", "send-quote"].includes(path) ? 35e3 : 15e3,
    ),
  });
}
function expire() {
  publish(empty);
  window.location.replace("/connexion");
}
export async function logout() {
  try {
    if ((await post("logout", {})).ok) return expire();
  } catch {
    /* Afficher le message de déconnexion. */
  }
  window.alert("Déconnexion impossible. Vérifiez votre connexion et réessayez.");
}
let revision = 0;
export async function refresh() {
  const id = ++revision;
  try {
    const r = await fetch("/api/expo/state", {
      cache: "no-store",
      signal: AbortSignal.timeout(1e4),
    });
    if (r.status === 401) return expire();
    if (!r.ok) throw Error();
    const state: Snapshot = await r.json();
    if (id !== revision) return;
    const ids = new Set(state.visitors.map((v) => v.id));
    publish({
      ...state,
      visitors: [
        ...pending().filter(
          (v) => !ids.has(v.id) && (v.canal === "qr" || v.agentId === state.actor.id),
        ),
        ...state.visitors,
      ],
      loaded: true,
      error: "",
    });
  } catch {
    if (id === revision)
      publish({
        ...cache,
        error: "Serveur inaccessible. Nouvelle tentative automatique.",
      });
  }
}
export async function saveSettings(settings: Settings) {
  const r = await post("settings", settings);
  if (r.status === 401) expire();
  if (!r.ok) throw Error();
  await refresh();
}
async function upload(entry: Entry): Promise<Visitor | null> {
  let r;
  try {
    r = await post("register", entry);
  } catch {
    return null;
  }
  if (r.status === 401) {
    expire();
    throw Error();
  }
  if (r.status >= 500) return null;
  if (!r.ok) throw Error();
  const result = await r.json();
  if (!result.reference) throw Error();
  return {
    ...entry,
    ...result,
    exemple: false,
  };
}
export async function addVisitor(entry: Entry) {
  if (entry.canal === "accueil")
    entry = {
      ...entry,
      agentId: cache.actor.id,
    };
  const result = navigator.onLine ? await upload(entry) : null;
  const v: Visitor = result ?? {
    ...entry,
    reference: "En attente",
    createdAt: new Date().toISOString(),
    statut: "attente_sync",
    simule: false,
    exemple: false,
  };
  if (!result) localStorage.setItem(prefix + v.id, JSON.stringify(v));
  if (cache.loaded) {
    revision++;
    publish({
      ...cache,
      visitors: [v, ...cache.visitors.filter((x) => x.id !== v.id)],
    });
  }
  return v;
}
let syncing = false;
export async function syncNow(team: boolean) {
  if (syncing || !navigator.onLine) return;
  syncing = true;
  try {
    for (const v of pending()) {
      if (
        v.canal === "accueil" &&
        (!team || !cache.loaded || (v.agentId && v.agentId !== cache.actor.id))
      )
        continue;
      try {
        const saved = await upload(
          v.canal === "accueil" && !v.agentId
            ? {
                ...v,
                agentId: "legacy",
              }
            : v,
        );
        if (!saved) break;
        localStorage.removeItem(prefix + v.id);
        window.dispatchEvent(new CustomEvent("expo-saved", { detail: saved }));
      } catch {
        continue;
      }
    }
  } finally {
    syncing = false;
  }
}
export async function mutateVisitor(
  path: "delete" | "resend" | "edit" | "send-quote" | "confirm-quote",
  v: Visitor,
  changes = {},
) {
  const response = await post(path, {
    id: v.id,
    version: v.version ?? 0,
    ...changes,
  });
  if (response.status === 401) return expire();
  await refresh();
  if (!response.ok)
    throw Error(
      response.status === 409
        ? "La fiche a changé ou un envoi est en cours. Rouvrez-la."
        : response.status === 502
          ? "Meta n’a pas confirmé cet envoi. Vérifiez le statut avant de réessayer."
          : "Action impossible. Vérifiez les champs, vos droits et la configuration.",
    );
}
export async function issueQuote(v: Visitor, items: Line[]): Promise<Quote> {
  const r = await post("quote", {
    id: v.id,
    version: v.version ?? 0,
    items,
  });
  if (r.status === 401) expire();
  if (!r.ok)
    throw new Error(
      "Enregistrement impossible. Rouvrez la fiche et vérifiez le montant ou la version du dossier.",
    );
  const doc = await r.json();
  await refresh();
  return doc;
}
