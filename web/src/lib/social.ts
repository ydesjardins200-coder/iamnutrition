/**
 * Signing in with Google or Apple. Off unless the provider's public id is set at build
 * (NEXT_PUBLIC_GOOGLE_CLIENT_ID, NEXT_PUBLIC_APPLE_SERVICES_ID) and the API holds its keys.
 * The provider's script is only fetched when someone reaches for its button: nothing is sent to Google or Apple
 * by just opening the sign-up page. Their sign-in window gives a one-time code; our API exchanges it with the
 * provider and opens the session (the browser never sees a token).
 */
export const GOOGLE_ID = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim();
export const APPLE_ID = (process.env.NEXT_PUBLIC_APPLE_SERVICES_ID ?? "").trim();
export type SocialProvider = "google" | "apple";
export const SOCIAL: SocialProvider[] = [...(GOOGLE_ID ? ["google" as const] : []), ...(APPLE_ID ? ["apple" as const] : [])];

const SRC: Record<SocialProvider, string> = {
  google: "https://accounts.google.com/gsi/client",
  apple: "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/fr_CA/appleid.auth.js",
};
const scripts = new Map<SocialProvider, Promise<void>>();
/** Fetches the provider's script once. Called when the button is approached, so the click itself can open the window. */
export function warm(provider: SocialProvider): Promise<void> {
  let p = scripts.get(provider);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SRC[provider]; s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { scripts.delete(provider); reject(new Error("script")); };
      document.head.appendChild(s);
    });
    scripts.set(provider, p);
  }
  return p;
}

interface GoogleCodeClient { requestCode(): void }
interface Providers {
  google?: { accounts: { oauth2: { initCodeClient(o: { client_id: string; scope: string; ux_mode: "popup"; callback(r: { code?: string; error?: string }): void; error_callback?(e: { type?: string }): void }): GoogleCodeClient } } };
  AppleID?: { auth: { init(o: { clientId: string; scope: string; redirectURI: string; usePopup: boolean }): void; signIn(): Promise<{ authorization?: { code?: string } }> } };
}

/** The visitor closed the provider's window: not an error to show. */
export class SocialCancelled extends Error {}

/** Opens the provider's sign-in window and resolves with its one-time code. */
export async function socialCode(provider: SocialProvider): Promise<string> {
  await warm(provider);
  const w = window as unknown as Providers;
  if (provider === "google") {
    const oauth = w.google?.accounts.oauth2;
    if (!oauth) throw new Error("google");
    return new Promise<string>((resolve, reject) => {
      oauth.initCodeClient({
        client_id: GOOGLE_ID, scope: "openid email", ux_mode: "popup",
        callback: (r) => (r.code ? resolve(r.code) : reject(r.error === "access_denied" ? new SocialCancelled() : new Error("google"))),
        error_callback: (e) => reject(e.type === "popup_closed" ? new SocialCancelled() : new Error("google")),
      }).requestCode();
    });
  }
  const apple = w.AppleID?.auth;
  if (!apple) throw new Error("apple");
  // The return address must be one registered with Apple for this Services ID; with a popup nothing is sent to it.
  apple.init({ clientId: APPLE_ID, scope: "email", redirectURI: `${window.location.origin}/connexion`, usePopup: true });
  try {
    const code = (await apple.signIn()).authorization?.code;
    if (!code) throw new Error("apple");
    return code;
  } catch (e) {
    const reason = (e as { error?: string } | null)?.error;
    throw reason === "popup_closed_by_user" || reason === "user_cancelled_authorize" ? new SocialCancelled() : new Error("apple");
  }
}
