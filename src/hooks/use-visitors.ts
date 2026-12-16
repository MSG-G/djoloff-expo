import { useEffect, useSyncExternalStore } from "react";
import { getServerSnapshot, getSnapshot, subscribe, refresh, syncNow } from "@/lib/visitors-store";

export function useVisitorsStore() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/** Synchronise les fiches en attente dès que l'appareil est en ligne et l'application ouverte. */
export function useAutoSync(team = false): boolean {
  const online = useOnline();
  useEffect(() => {
    const run = async () => {
      if (online) await syncNow(team);
      if (team) await refresh();
    };
    void run();
    const timer = setInterval(run, 5000);
    return () => clearInterval(timer);
  }, [online, team]);
  return online;
}
