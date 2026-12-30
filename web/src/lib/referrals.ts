import { json, request } from "./api";

/** owedCents is negative when a refund came after the payout: taken off the next one. refundedCents: commission taken back. */
export interface ReferralTotals { subscriptionCents: number; shopCents: number; owedCents: number; paidCents: number; refundedCents: number }
export interface ProPromo { code: string; link: string; isActive: boolean; members: number; earned: ReferralTotals; subscriptionRatePct: number; shopRatePct: number; noCommission?: boolean }
/** What the pro can earn on with this member. Null: nothing (not even said). */
export interface Earning { subscription: boolean; shop: boolean }
export interface MyReferral { code: string | null; proName: string | null; since: string | null; earns?: Earning | null }
export interface AdminReferralRow { proUserId: string; proName: string; email: string | null; code: string | null; isActive: boolean; members: number; earned: ReferralTotals; noCommission: boolean }
export interface AdminReferrals { subscriptionRatePct: number; shopRatePct: number; pros: AdminReferralRow[] }

/** Pros' promo codes: the pro's code and what it brought, the member's code, the admin's rates and payouts. */
export const referralApi = {
  pro: () => request<ProPromo>("/pro/promo"),
  setCode: (code: string) => request<ProPromo>("/pro/promo", { method: "PUT", body: json({ code }) }),
  /** Public: the pro's name behind a code (404 = unknown or stopped). */
  check: (code: string) => request<{ proName: string }>(`/promo/${encodeURIComponent(code.trim())}`),
  mine: () => request<MyReferral>("/account/promo"),
  apply: (code: string) => request<MyReferral>("/account/promo", { method: "POST", body: json({ code }) }),
  admin: () => request<AdminReferrals>("/admin/referrals"),
  setRates: (subscriptionRatePct: number, shopRatePct: number) => request<void>("/admin/referrals/rates", { method: "PUT", body: json({ subscriptionRatePct, shopRatePct }) }),
  setActive: (proUserId: string, isActive: boolean) => request<void>(`/admin/referrals/${proUserId}/active`, { method: "PUT", body: json({ isActive }) }),
  /** "Sans ristourne": nothing more is credited to this pro. */
  setNoCommission: (proUserId: string, noCommission: boolean) => request<void>(`/admin/referrals/${proUserId}/commission`, { method: "PUT", body: json({ noCommission }) }),
  markPaid: (proUserId: string) => request<{ paidCents: number }>(`/admin/referrals/${proUserId}/paid`, { method: "POST" }),
};

const PENDING = "iam_promo_code";
/** The code of the affiliate link, kept in this browser until the account exists. */
export const pendingCode = {
  get: () => { try { return localStorage.getItem(PENDING); } catch { return null; } },
  set: (code: string) => { try { localStorage.setItem(PENDING, code); } catch { /* ignore */ } },
  clear: () => { try { localStorage.removeItem(PENDING); } catch { /* ignore */ } },
};

export const cleanCode = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 20);
