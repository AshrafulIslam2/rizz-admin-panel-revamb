"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CLIENT_API_BASE } from "@/lib/api-base";

export const EXP = `${CLIENT_API_BASE}/expenses`;

// ── Types (mirror the backend's src/expenses) ───────────────────────────────

export type Permission = "view" | "add" | "edit" | "approve" | "pay" | "payroll" | "settings";
export type Place = { id: string; name: string; type: "factory" | "showroom" | "other"; address: string | null; active: boolean };
export type Method = { id: string; code: string; name: string; default_charge: number; active: boolean };
export type Account = { id: string; name: string; method_code: string | null; number: string | null; note: string | null; active: boolean };
export type Option = { id: string; list: string; value: string; active: boolean };
export type Category = { id: string; key: string | null; name: string; group: "factory" | "showroom" | "general" | "charges"; parent_id: string | null; fields: string[]; active: boolean; children: Category[] };
export type MaterialType = { id: string; key: string | null; name: string; parent_id: string | null; units: string[]; count_base: "pair" | "piece"; attributes: string[]; size_wise: boolean; code_prefix: string; active: boolean };
export type MaterialGroup = MaterialType & { types: MaterialType[] };
export type Rules = { ot_days: number; ot_hours: number; ot_multiplier: number; bonus_percent: number; week_starts_on: number; owner_name: string };
export type MachineBrief = { id: string; code: string; name: string; ownership: string; owner_name: string | null; rent_amount: number | null; location_id: string | null };
export type Setup = {
  today: string; me: { name: string; owner: boolean; permissions: Permission[] };
  locations: Place[]; methods: Method[]; accounts: Account[]; lists: Record<string, Option[]>; machines: MachineBrief[]; settings: Rules;
  /** Printed at the top of every voucher and report */
  company: { name: string; tagline: string; address: string; contact: string };
  categories: Category[]; material_groups: MaterialGroup[]; category_fields: string[]; material_fields: string[];
};

export type Slip = { id: string; entity: string; entity_id: string | null; kind: string; filename: string; mime: string; size: number; uploaded_by: string; created_at: string };
export type History = { id: string; action: string; summary: string; by: string; created_at: string };
export type Material = {
  id: string; code: string; name: string; category_id: string; image: string | null; colors: string[]; thicknesses: string[]; sizes: string[]; unit: string; brand: string | null;
  attributes: Record<string, string> | null; default_supplier_id: string | null; default_supplier: { id: string; name: string } | null; last_price: number | null; last_unit: string | null; last_purchase_on: string | null;
  note: string | null; active: boolean; type_key: string; type_name: string; group_id: string; group_name: string | null; units: string[]; count_base: "pair" | "piece"; fields: string[]; size_wise: boolean; used: number;
};
export type Line = {
  id?: string; material_id: string | null; name: string; code: string | null; image: string | null; group_name: string | null; type_name: string | null; color: string | null; thickness: string | null; size: string | null;
  size_qty: Record<string, number> | null; attributes: Record<string, string> | null; qty: number; unit: string; base_qty: number; base_unit: string; unit_price: number; total: number; note: string | null;
};
export type PayStatus = "due" | "partial" | "paid";
export type Payment = {
  id: string; payment_no: string; batch_id: string | null; purpose: string; supplier_id: string | null; employee_id: string | null; party_name: string | null; date: string;
  method_code: string; method_name: string; account_id: string | null; account_name: string | null; amount: number; charge: number; charge_name: string | null; charge_note: string | null; reference: string | null; note: string | null;
  salary_month: string | null; week_no: number | null; reason: string | null; monthly_adjust: number | null; opening: boolean; approval: string; status: "active" | "void"; void_reason: string | null; voided_by: string | null; created_by: string; created_at: string;
  title?: string; left?: number; outflow?: number; slips?: number; settlements?: any[];
};
export type EntryRow = {
  id: string; expense_no: string; kind: string; head: string; name: string; date: string; month: string | null; category_id: string | null; category_name: string | null; subcategory_id: string | null; subcategory_name: string | null;
  location_id: string | null; location_name: string | null; location_type: string; supplier_id: string | null; employee_id: string | null; party_name: string | null; machine_id: string | null; bill_no: string | null; description: string | null; note: string | null;
  subtotal: number; discount: number; extra_charges: number; total: number; settled: number; due: number; pay_status: PayStatus; meta: any; link_ids: string[]; approval: "approved" | "pending"; status: "active" | "void"; void_reason: string | null; voided_by: string | null; voided_at: string | null;
  created_by: string; updated_by: string | null; approved_by: string | null; created_at: string; updated_at: string; line_count?: number;
  lines?: Partial<Line>[]; attachments?: { id: string; entity: string; filename: string; mime: string }[];
};
export type Entry = Omit<EntryRow, "lines" | "attachments"> & {
  lines: Line[]; attachments: Slip[]; history: History[]; machine: any; supplier: any; employee: any;
  payments: { id: string; amount: number; date: string; kind: "payment" | "advance"; voided_at: string | null; void_reason: string | null; payment: Payment }[];
  purchases: { id: string; expense_no: string; name: string; date: string; party_name: string | null; total: number; status: string }[];
  landed: { transport: number; total: number; from: { id: string; expense_no: string; total: number; share: number }[] } | null;
};

// ── Calling the backend ─────────────────────────────────────────────────────

export type Match = { id: string; no?: string; type: string; date?: string; name?: string; amount?: number };
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly matches: Match[] = []) { super(message); }
}

export async function api<T = any>(path: string, method = "GET", body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  const r = await fetch(`${EXP}${path}`, {
    method, cache: "no-store",
    headers: body && !form ? { "Content-Type": "application/json" } : undefined,
    body: body === undefined ? undefined : form ? body : JSON.stringify(body),
  });
  const d = await r.json().catch(() => null);
  if (!r.ok) {
    const message = Array.isArray(d?.message) ? d.message.join(", ") : d?.message;
    throw new ApiError(message || (r.status === 502 ? "The backend is not reachable. Try again in a moment." : `Error ${r.status}`), r.status, d?.code, d?.matches ?? []);
  }
  return d as T;
}

export const query = (q: Record<string, string | number | boolean | null | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== "" && v !== false) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

/** One id per form, so a double click or a retry can never save the same thing twice. */
export const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);

// ── Text ────────────────────────────────────────────────────────────────────

export const tk = (n: number | null | undefined) => {
  const v = Math.round(((n ?? 0) + Number.EPSILON) * 100) / 100;
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
  return `${v < 0 ? "−" : ""}৳${s}`;
};
export const num = (n: number | null | undefined) => (Math.round((n ?? 0) * 1000) / 1000).toLocaleString("en-US", { maximumFractionDigits: 3 });
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "2026-12-25" → "25 Dec 2026" */
export const dayText = (d: string | null | undefined) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${Number(d.slice(8, 10))} ${MON[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : "—");
/** "2026-12" → "December 2026" */
export const monthText = (m: string | null | undefined, short = false) => (m && /^\d{4}-\d{2}/.test(m) ? `${(short ? MON : MONTHS)[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}` : "—");
export const timeText = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" }) : "—";
export const today = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
export const thisMonth = () => today().slice(0, 7);
export const shiftMonth = (m: string, n: number) => {
  const i = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
};

export const ATTR: Record<string, string> = {
  color: "Color", thickness: "Thickness", size: "Size", brand: "Brand", leather_type: "Leather type", type: "Type", striker_number: "Striker number", buckle_type: "Buckle type", last_number: "Last number",
};
export const KIND_TEXT: Record<string, string> = { expense: "Expense", purchase: "Raw material purchase", machine: "Machine purchase", transport: "Transport", salary: "Salary", bonus: "Eid bonus", opening: "Opening due" };
export const BONUS: Record<string, string> = { fitr: "Eid-ul-Fitr", adha: "Eid-ul-Adha", other: "Other" };

export const variantText = (l: { color?: string | null; thickness?: string | null; size?: string | null; size_qty?: Record<string, number> | null }) =>
  [l.color, l.thickness, l.size && `size ${l.size}`].filter(Boolean).join(" · ");
export const sizeText = (s: Record<string, number> | null | undefined) =>
  s ? Object.entries(s).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).map(([k, v]) => `${k}: ${num(v)}`).join(", ") : "";

/** How many pairs / pieces are in one unit of this material. */
export const unitFactor = (unit: string) => (unit === "Dozen" ? 12 : 1);

export const fileUrl = (id: string, download = false) => `${EXP}/files/${id}${download ? "?download=1" : ""}`;
export const photoUrl = (id: string | null | undefined) => (id ? fileUrl(id) : null);

// ── Setup (lists and settings), loaded once and shared ──────────────────────

let cached: Setup | null = null;
let loading: Promise<Setup> | null = null;
const listeners = new Set<(s: Setup) => void>();

export async function loadSetup(force = false): Promise<Setup> {
  if (cached && !force) return cached;
  if (!loading) {
    loading = api<Setup>("/setup").then((s) => { cached = s; listeners.forEach((f) => f(s)); return s; }).finally(() => { loading = null; });
  }
  return loading;
}

export function useSetup() {
  const [setup, setSetup] = useState<Setup | null>(cached);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    listeners.add(setSetup);
    loadSetup().then(setSetup).catch((e) => setError(e.message));
    return () => { listeners.delete(setSetup); };
  }, []);
  const reload = useCallback(() => loadSetup(true).catch((e) => { setError(e.message); throw e; }), []);
  const can = useCallback((p: Permission) => !!setup && (setup.me.owner || setup.me.permissions.includes(p)), [setup]);
  return { setup, error, reload, can };
}

/** Loads something and keeps it fresh; `reload` fetches again without blanking the page. */
export function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);
  const reload = useCallback(async () => {
    if (!path) return;
    const n = ++latest.current;
    setBusy(true);
    try {
      const d = await api<T>(path);
      if (n === latest.current) { setData(d); setError(null); }
    } catch (e: any) {
      if (n === latest.current) setError(e.message);
    } finally {
      if (n === latest.current) setBusy(false);
    }
  }, [path]);
  useEffect(() => { reload(); }, [reload]);
  return { data, setData, error, busy, reload };
}

/** Waits until typing stops. */
export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/**
 * Saving with the duplicate check: when the backend says "this is already
 * entered", the matches are shown and the same save can be sent again on purpose.
 */
export function useSave() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dup, setDup] = useState<{ message: string; matches: Match[]; again: () => void } | null>(null);
  const run = useCallback((fn: (confirmed: boolean) => Promise<void>) => {
    const go = async (confirmed: boolean) => {
      setBusy(true); setError(null); setDup(null);
      try { await fn(confirmed); } catch (e: any) {
        if (e instanceof ApiError && e.code === "DUPLICATE") setDup({ message: e.message, matches: e.matches, again: () => { void go(true); } });
        else setError(e.message ?? "Something went wrong.");
      } finally { setBusy(false); }
    };
    return go(false);
  }, []);
  const clear = useCallback(() => { setError(null); setDup(null); }, []);
  return { busy, error, dup, run, clear, setError };
}

// ── Slips: photos are made smaller before upload ────────────────────────────

export async function shrink(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 400_000) return file;
  try {
    const img = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.8));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}

export async function uploadSlips(files: File[], extra: Record<string, string> = {}): Promise<Slip[]> {
  const form = new FormData();
  for (const f of files) form.append("files", await shrink(f));
  for (const [k, v] of Object.entries(extra)) form.append(k, v);
  return api<Slip[]>("/files", "POST", form);
}

/** Material and machine pictures go to the same image host as product photos. */
export async function uploadImage(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", await shrink(file));
  const r = await fetch(`${CLIENT_API_BASE}/uploads`, { method: "POST", body: form });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d?.url) throw new Error(d?.message || "The picture could not be uploaded.");
  return d.url as string;
}
