"use client";

import { useRouter } from "next/navigation";
import { createContext, Fragment, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ErrorScreen } from "./ErrorScreen";
import { api, ApiError, type Me } from "@/lib/api";
import { offline } from "@/lib/offline";

const MeContext = createContext<{ me: Me | null; reload: () => Promise<void> }>({ me: null, reload: async () => {} });

/** What a page may decide on once, when it opens. If the server says otherwise, the page opens again with the right answer. */
const rights = (m: Me) => JSON.stringify([m.id, m.roles, m.premium, m.hasProfile, m.features ?? null, m.off ?? null]);

/**
 * Loads /api/me. Expired session → back to the login page.
 * remembered: the app opens at once on the account as last seen on this device, and the server confirms it a moment later (it checks
 * every call anyway: an old answer shows a page, it never opens a right).
 */
export function MeProvider({ children, remembered = false }: { children: React.ReactNode; remembered?: boolean }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [opened, setOpened] = useState("");
  /** Open on a remembered account that the server has not confirmed yet. */
  const unsure = useRef(false);
  /** The account could not be loaded (server or network): say so, instead of "Chargement…" forever. */
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    try {
      const m = await api.me();
      setMe(m);
      // Only this first answer can open the page again: later ones follow something the member just did on it.
      if (unsure.current) { unsure.current = false; setOpened(rights(m)); }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) router.replace(`/connexion?suivant=${encodeURIComponent(location.pathname + location.search)}`);
      else setFailed(true);
    }
  }, [router]);

  // Before the first paint: no "Chargement…" to flash past.
  useLayoutEffect(() => {
    const kept = remembered ? offline.me() : null;
    if (kept) { unsure.current = true; setMe(kept); setOpened(rights(kept)); }
  }, [remembered]);
  useEffect(() => { reload(); }, [reload]);

  if (!me && failed) return <ErrorScreen home="/" homeLabel="Retour à l'accueil" />;
  if (!me) return <div className="grid min-h-dvh place-items-center text-muted">Chargement…</div>;
  return <MeContext.Provider value={{ me, reload }}><Fragment key={opened}>{children}</Fragment></MeContext.Provider>;
}

export const useMe = () => {
  const ctx = useContext(MeContext);
  return { me: ctx.me!, reload: ctx.reload };
};
