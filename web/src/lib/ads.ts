// Ad spaces in the member app (Admin › Publicités).
import { json, request } from "./api";

export type AdKind = "Internal" | "Sponsored";
export type AdSlot = "Today" | "Journal" | "Both";
export type AdAudience = "All" | "FreeOnly";
export type AdStatus = "Draft" | "Pending" | "Approved" | "Rejected" | "Paused";

export interface AdCard { id: string; kind: AdKind; advertiserName: string | null; title: string; body: string; ctaLabel: string; url: string; imageUrl: string | null }
export interface AdminAd extends AdCard {
  slot: AdSlot; audience: AdAudience; startsOn: string | null; endsOn: string | null; status: AdStatus; rejectReason: string | null; priority: number;
  impressions: number; clicks: number; live: boolean; createdAt: string; reviewedAt: string | null;
}
export interface AdEdit {
  kind: AdKind; advertiserName: string | null; title: string; body: string; ctaLabel: string; url: string; imageUrl: string | null;
  slot: AdSlot; audience: AdAudience; startsOn: string | null; endsOn: string | null; priority: number;
}

export const adsApi = {
  /** One ad for the space, or null. */
  get: (slot: "Today" | "Journal") => request<AdCard | undefined>(`/ads/${slot}`).then((a) => a ?? null),
  view: (id: string) => request<void>(`/ads/${id}/view`, { method: "POST" }),
  click: (id: string) => request<void>(`/ads/${id}/click`, { method: "POST" }),
};

export const adAdminApi = {
  list: () => request<AdminAd[]>("/admin/ads"),
  create: (a: AdEdit) => request<AdminAd>("/admin/ads", { method: "POST", body: json(a) }),
  update: (id: string, a: AdEdit) => request<AdminAd>(`/admin/ads/${id}`, { method: "PUT", body: json(a) }),
  submit: (id: string) => request<AdminAd>(`/admin/ads/${id}/submit`, { method: "POST" }),
  review: (id: string, approve: boolean, reason?: string) => request<AdminAd>(`/admin/ads/${id}/review`, { method: "POST", body: json({ approve, reason }) }),
  pause: (id: string) => request<AdminAd>(`/admin/ads/${id}/pause`, { method: "POST" }),
  remove: (id: string) => request<void>(`/admin/ads/${id}`, { method: "DELETE" }),
};

export const STATUS_LABEL: Record<AdStatus, string> = { Draft: "Brouillon", Pending: "En attente d'approbation", Approved: "Approuvée", Rejected: "Refusée", Paused: "En pause" };
export const SLOT_LABEL: Record<AdSlot, string> = { Today: "Aujourd'hui", Journal: "Journal", Both: "Les deux" };
export const AUDIENCE_LABEL: Record<AdAudience, string> = { All: "Tous les membres", FreeOnly: "Membres gratuits seulement" };
