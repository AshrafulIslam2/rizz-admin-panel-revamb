import { CLIENT_API_BASE } from "@/lib/api-base";

export const API = CLIENT_API_BASE;

export type WLine = {
  product_id: string | null; name: string; code: string | null; color: string | null;
  image: string | null; qty: number; unit_price: number; total: number;
};
export type WPayment = {
  id: string; invoice_id: string; amount: number; method: string; reference: string | null; note: string | null;
  paid_at: string; voided_at: string | null; void_reason: string | null; invoice_number?: string;
  invoice?: { id: string; invoice_number: string; client_name: string; business_name: string | null; status: string };
};
export type PayStatus = "due" | "partial" | "cleared" | "cancelled";
export type WInvoice = {
  id: string; invoice_number: string; client_id: string; client_name: string; business_name: string | null;
  client_phone: string; client_address: string | null; invoice_date: string; items: WLine[];
  subtotal: number; discount: number; delivery_charge: number; grand_total: number; note: string | null;
  status: "active" | "cancelled"; cancel_reason: string | null;
  item_count: number; pairs: number; dozens: number; extra_pairs: number;
  received: number; due: number; pay_status: PayStatus;
  payments?: WPayment[];
  history?: { id: string; action: string; summary: string; changed_by: string; created_at: string }[];
};
export type WClient = {
  id: string; name: string; business_name: string | null; phone: string; address: string | null; note: string | null;
  invoices?: number; pairs?: number; total?: number; received?: number; due?: number; last_invoice?: string | null;
};

export async function call<T = any>(path: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(Array.isArray(d?.message) ? d.message.join(", ") : d?.message || `Error ${r.status}`);
  return d as T;
}

export const taka = (n: number) => `৳${(Math.round((n || 0) * 100) / 100).toLocaleString("en-US")}`;
export const day = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" }) : "—";
/** Today in Dhaka, YYYY-MM-DD. */
export const todayDhaka = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
export const toDhakaInput = (iso: string) => new Date(new Date(iso).getTime() + 6 * 3600_000).toISOString().slice(0, 10);
export const dozenText = (pairs: number) => {
  const d = Math.floor(pairs / 12), r = pairs % 12;
  return d ? `${d} dozen${r ? ` ${r} pair${r === 1 ? "" : "s"}` : ""}` : `${r} pair${r === 1 ? "" : "s"}`;
};

export const STATUS: Record<PayStatus, { text: string; cls: string }> = {
  due: { text: "Due", cls: "border-rose-200 bg-rose-50 text-rose-700" },
  partial: { text: "Partial Paid", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  cleared: { text: "Cleared", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  cancelled: { text: "Cancelled", cls: "border-slate-200 bg-slate-100 text-slate-500" },
};

export const METHODS = ["cash", "bank", "bkash", "nagad", "other"] as const;
export const METHOD_LABEL: Record<string, string> = { cash: "Cash", bank: "Bank", bkash: "bKash", nagad: "Nagad", other: "Other" };

export const field = "w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-400";
export const lbl = "mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500";
export const btn = "rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
