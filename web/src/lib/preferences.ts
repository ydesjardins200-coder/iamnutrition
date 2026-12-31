// What the member likes, kept with their account (never in the browser). Same closed lists on the server: PreferenceEndpoints.cs.
import { useCallback, useEffect, useState } from "react";
import { json, request } from "./api";
import type { Sport } from "./sport";
import type { FoodTopic } from "./topics";

export interface Preferences { sport: Sport | null; foodTopics: FoodTopic[] }

const api = {
  get: () => request<Preferences>("/preferences"),
  saveSport: (sport: Sport) => request<Preferences>("/preferences/sport", { method: "PUT", body: json(sport) }),
  eraseSport: () => request<Preferences>("/preferences/sport", { method: "DELETE" }),
  saveFood: (topics: FoodTopic[]) => request<Preferences>("/preferences/food", { method: "PUT", body: json({ topics }) }),
};

/** `data` is undefined while loading, and stays so when `failed`. The two writes say whether they went through. */
export function usePreferences() {
  const [data, setData] = useState<Preferences>();
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => { setFailed(false); api.get().then(setData).catch(() => setFailed(true)); }, []);
  useEffect(load, [load]);
  const write = async (call: Promise<Preferences>) => {
    try { setData(await call); return true; } catch { return false; }
  };
  return {
    data, failed, retry: load,
    saveSport: (sport: Sport | null) => write(sport ? api.saveSport(sport) : api.eraseSport()),
    saveFood: (topics: FoodTopic[]) => write(api.saveFood(topics)),
  };
}

export const NOT_SAVED = "Ce n’est pas enregistré. Vérifie ta connexion, puis réessaie.";
