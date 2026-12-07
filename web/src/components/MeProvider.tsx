"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, ApiError, type Me } from "@/lib/api";

const MeContext = createContext<{ me: Me | null; reload: () => Promise<void> }>({ me: null, reload: async () => {} });

/** Loads /api/me. Expired session → back to the login page. */
export function MeProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);

  const reload = useCallback(async () => {
    try {
      setMe(await api.me());
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) router.replace(`/connexion?suivant=${encodeURIComponent(location.pathname + location.search)}`);
    }
  }, [router]);

  useEffect(() => { reload(); }, [reload]);

  if (!me) return <div className="grid min-h-dvh place-items-center text-muted">Chargement…</div>;
  return <MeContext.Provider value={{ me, reload }}>{children}</MeContext.Provider>;
}

export const useMe = () => {
  const ctx = useContext(MeContext);
  return { me: ctx.me!, reload: ctx.reload };
};
