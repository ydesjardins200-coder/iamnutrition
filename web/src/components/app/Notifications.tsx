"use client";

import { useCallback, useEffect, useState } from "react";
import { notificationApi, type NotificationConfig, type NotificationSettings, type WeekDay } from "@/lib/api";
import { Card, ICONS, Ico, CardTitle } from "./ui";

const DAYS: [WeekDay, string][] = [["Monday", "Lundi"], ["Tuesday", "Mardi"], ["Wednesday", "Mercredi"], ["Thursday", "Jeudi"], ["Friday", "Vendredi"], ["Saturday", "Samedi"], ["Sunday", "Dimanche"]];
type DeviceState = "unsupported" | "ios-install" | "denied" | "off" | "on";

function keyBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** This device's push status, and the action that subscribes it (must come from a tap: iPhone requires it). */
export function usePushDevice(config: NotificationConfig | null) {
  const [state, setState] = useState<DeviceState>("unsupported");
  /** False until the device has been looked at once (the state above starts as a guess). */
  const [checked, setChecked] = useState(false);
  const refresh = useCallback(async () => {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState(ios && !standalone ? "ios-install" : "unsupported");
    if (Notification.permission === "denied") return setState("denied");
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    setState(sub && Notification.permission === "granted" ? "on" : "off");
  }, []);
  useEffect(() => { refresh().catch(() => setState("unsupported")).finally(() => setChecked(true)); }, [refresh, config?.devices]);

  async function enable() {
    if (!config?.publicKey) return "Notifications non offertes.";
    const perm = await Notification.requestPermission();
    if (perm !== "granted") { await refresh(); return perm === "denied" ? "Notifications refusées. Tu peux les réactiver dans les réglages de ton téléphone." : null; }
    const reg = await navigator.serviceWorker.ready;
    let sub: PushSubscription;
    try { sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(config.publicKey) }); }
    catch { await refresh(); return "L'activation n'a pas fonctionné sur ce navigateur. Réessaie depuis l'app installée sur ton téléphone."; }
    const j = sub.toJSON();
    await notificationApi.addDevice({ endpoint: sub.endpoint, p256dh: j.keys?.p256dh ?? "", auth: j.keys?.auth ?? "" });
    await refresh();
    return null;
  }
  async function disable() {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) { await notificationApi.removeDevice(sub.endpoint).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
    await refresh();
  }
  return { state, checked, enable, disable };
}

/** Account page: turn notifications on for this device and choose the reminders. */
export function NotificationsCard() {
  const [config, setConfig] = useState<NotificationConfig | null>(null);
  const [s, setS] = useState<NotificationSettings | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => notificationApi.config().then((c) => { setConfig(c); setS(c.settings); }).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  const device = usePushDevice(config);
  if (!config?.enabled) return null;

  const set = <K extends keyof NotificationSettings>(k: K, v: NotificationSettings[K]) => setS((x) => (x ? { ...x, [k]: v } : x));
  const run = async (f: () => Promise<string | null | void>) => {
    setBusy(true); setMsg(null);
    try { const r = await f(); if (r) setMsg({ ok: false, text: r }); } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" }); }
    finally { setBusy(false); }
  };
  const time = "h-10 rounded-xl border border-spruce/15 bg-white px-2 text-sm tabular-nums";
  const row = "flex min-h-12 items-center justify-between gap-3 border-t border-spruce/[0.07] py-2";

  return (
    <Card>
      <CardTitle icon={ICONS.bell} tone="sky" title="Notifications" />

      {device.state === "ios-install" && <p className="mt-2 rounded-xl bg-spruce/[0.04] px-3 py-2.5 text-sm text-spruce/75">Sur iPhone, installe d&apos;abord l&apos;app sur ton écran d&apos;accueil, puis ouvre-la depuis son icône pour activer les rappels.</p>}
      {device.state === "unsupported" && <p className="mt-2 text-sm text-spruce/70">Ce navigateur ne permet pas les notifications.</p>}
      {device.state === "denied" && <p className="mt-2 rounded-xl bg-[#fdf3e3] px-3 py-2.5 text-sm text-[#6b4a10]">Les notifications sont bloquées pour l&apos;app. Réactive-les dans les réglages de ton téléphone (Notifications → I AM).</p>}
      {device.state === "off" && (
        <>
          <p className="mt-1 text-sm text-spruce/70">Des rappels pour noter tes repas, te peser et boire de l&apos;eau. Le texte reste neutre : jamais ton poids ni tes données.</p>
          <button type="button" disabled={busy} onClick={() => run(async () => { const r = await device.enable(); await load(); return r; })} className="btn-primary mt-3 min-h-11 !px-5">Activer sur cet appareil</button>
        </>
      )}
      {device.state === "on" && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sprout px-3 py-1 text-sm font-semibold text-[#235c26]"><Ico d={ICONS.check} size={16} />Activées sur cet appareil</span>
          <button type="button" disabled={busy} onClick={() => run(async () => { const r = await notificationApi.test(); setMsg({ ok: true, text: r.sent ? "Notification envoyée." : "Aucun appareil n'a répondu." }); })} className="min-h-10 rounded-full px-3 text-sm font-semibold text-leaf">Envoyer un test</button>
          <button type="button" disabled={busy} onClick={() => run(async () => { await device.disable(); await load(); })} className="min-h-10 rounded-full px-3 text-sm font-semibold text-spruce/60">Désactiver</button>
        </div>
      )}

      {s && (device.state === "on" || config.devices > 0) && (
        <form className="mt-3" onSubmit={(e) => { e.preventDefault(); run(async () => { setS(await notificationApi.save(s)); setMsg({ ok: true, text: "Rappels enregistrés." }); }); }}>
          <label className={row}><span className="text-sm font-semibold">Noter mes repas</span><input type="checkbox" checked={s.mealsEnabled} onChange={(e) => set("mealsEnabled", e.target.checked)} className="h-5 w-5 accent-[#3e8e41]" /></label>
          {s.mealsEnabled && (
            <div className="grid grid-cols-3 gap-2 pb-2 [&_input]:min-w-0 [&_input]:px-1.5">
              {([["breakfastAt", "Déjeuner"], ["lunchAt", "Dîner"], ["dinnerAt", "Souper"]] as const).map(([k, l]) => (
                <label key={k} className="text-xs font-semibold text-spruce/60">{l}<input type="time" min="05:00" max="21:59" value={s[k]} onChange={(e) => set(k, e.target.value)} className={`mt-1 block w-full ${time}`} /></label>
              ))}
              <p className="col-span-3 text-xs text-spruce/55">Seulement si le repas n&apos;est pas déjà dans ton journal.</p>
            </div>
          )}
          <label className={row}><span className="text-sm font-semibold">Pesée de la semaine</span><input type="checkbox" checked={s.weighInEnabled} onChange={(e) => set("weighInEnabled", e.target.checked)} className="h-5 w-5 accent-[#3e8e41]" /></label>
          {s.weighInEnabled && (
            <div className="grid grid-cols-2 gap-2 pb-2">
              <label className="text-xs font-semibold text-spruce/60">Jour<select value={s.weighInDay} onChange={(e) => set("weighInDay", e.target.value as WeekDay)} className={`mt-1 block w-full ${time}`}>{DAYS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
              <label className="text-xs font-semibold text-spruce/60">Heure<input type="time" min="05:00" max="21:59" value={s.weighInAt} onChange={(e) => set("weighInAt", e.target.value)} className={`mt-1 block w-full ${time}`} /></label>
            </div>
          )}
          <label className={row}><span><span className="block text-sm font-semibold">Boire de l&apos;eau</span><span className="block text-xs text-spruce/55">10 h 30, 14 h et 16 h 30, si tu es en retard sur ton objectif</span></span><input type="checkbox" checked={s.waterEnabled} onChange={(e) => set("waterEnabled", e.target.checked)} className="h-5 w-5 accent-[#3e8e41]" /></label>
          <label className={row}><span><span className="block text-sm font-semibold">Mon plan type</span><span className="block text-xs text-spruce/55">Début de chaque semaine et fin du plan</span></span><input type="checkbox" checked={s.programEnabled} onChange={(e) => set("programEnabled", e.target.checked)} className="h-5 w-5 accent-[#3e8e41]" /></label>
          <label className={row}><span><span className="block text-sm font-semibold">Nouvelles de I AM NUTRITION</span><span className="block text-xs text-spruce/55">Nouveautés de l&apos;app et annonces de l&apos;équipe, à l&apos;occasion</span></span><input type="checkbox" checked={s.newsEnabled ?? true} onChange={(e) => set("newsEnabled", e.target.checked)} className="h-5 w-5 accent-[#3e8e41]" /></label>
          <label className={row}><span><span className="block text-sm font-semibold">Bilan de la semaine</span><span className="block text-xs text-spruce/55">Dimanche, 18 h</span></span><input type="checkbox" checked={s.weeklyRecapEnabled} onChange={(e) => set("weeklyRecapEnabled", e.target.checked)} className="h-5 w-5 accent-[#3e8e41]" /></label>
          <label className={row}><span><span className="block text-sm font-semibold">Mon professionnel</span><span className="block text-xs text-spruce/55">Nouveau plan ou recommandation</span></span><input type="checkbox" checked={s.proEnabled} onChange={(e) => set("proEnabled", e.target.checked)} className="h-5 w-5 accent-[#3e8e41]" /></label>
          <button type="submit" disabled={busy} className="btn-ghost mt-3 min-h-11 border-spruce/15 bg-white !px-5">Enregistrer mes rappels</button>
        </form>
      )}
      {msg && <p role="status" className={`mt-3 rounded-xl px-3 py-2 text-sm font-semibold ${msg.ok ? "bg-sprout text-[#235c26]" : "bg-[#fbeceb] text-[#8a2a20]"}`}>{msg.text}</p>}
    </Card>
  );
}

/**
 * Today page: one tap to turn the reminders on (hidden 30 days after "Plus tard"). Shown wherever the browser can
 * receive them: the installed app, and a plain tab on Android or on a computer. Reminders are what brings a new
 * member back the next day, so this is not kept for the installed app only.
 * fallback: shown instead when there is nothing to offer here (already on, refused, put off, or an iPhone where
 * the app must be installed first): the install card.
 */
export function NotificationsPrompt({ fallback = null }: { fallback?: React.ReactNode }) {
  const [config, setConfig] = useState<NotificationConfig | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [hidden, setHidden] = useState(true);
  /** "Plus tard" was just tapped: nothing takes this card's place until the next visit. */
  const [putOff, setPutOff] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    try { setHidden(Date.now() - Number(localStorage.getItem("iam-notif-dismissed") ?? 0) < 30 * 864e5); } catch { setHidden(false); }
    notificationApi.config().then(setConfig).catch(() => {}).finally(() => setLoaded(true));
  }, []);
  const device = usePushDevice(config);
  // Nothing until both are known: no card that appears and is replaced by another a moment later.
  if (!loaded || !device.checked || putOff) return null;
  if (hidden || !config?.enabled || device.state !== "off") return <>{fallback}</>;
  return (
    <Card className="mt-4">
      <CardTitle icon={ICONS.bell} tone="sky" title="Active tes rappels" sub="Un petit rappel pour noter tes repas et ta pesée. Tu choisis lesquels dans Compte." />
      {error && <p className="mt-2 text-sm text-[#8a2a20]">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={async () => { try { const r = await device.enable(); if (r) setError(r); } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); } }} className="btn-primary min-h-11 !px-5">Activer les rappels</button>
        <button type="button" onClick={() => { try { localStorage.setItem("iam-notif-dismissed", String(Date.now())); } catch { /* storage unavailable */ } setPutOff(true); }} className="min-h-11 rounded-full px-4 text-sm font-semibold text-spruce/60">Plus tard</button>
      </div>
    </Card>
  );
}
