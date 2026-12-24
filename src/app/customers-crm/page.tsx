"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CLIENT_API_BASE } from "@/lib/api-base";
import { ORDER_STATUS_LABEL, statusOf } from "@/lib/order-status";

const API = CLIENT_API_BASE;
const PAGE = 50;

type Channel = "online" | "shop" | "both" | "none";
type Customer = {
  phone: string;
  name: string;
  email: string | null;
  address: string | null;
  notes: string | null;
  manual_id: string | null;
  channel: Channel;
  online: { orders: number; delivered: number; open: number; cancelled: number; fake: number; returned: number; spend: number };
  shop: { sales: number; spend: number; refunds: number };
  purchases: number;
  total_spend: number;
  first_seen: string;
  last_seen: string;
  last_purchase: string | null;
  days_since_purchase: number | null;
  flags: { repeat: boolean; fake_history: boolean; high_cancel: boolean };
};
type Summary = {
  customers: number; buyers: number; repeat: number; online_only: number; shop_only: number;
  both: number; fake_history: number; new_30_days: number; total_spend: number;
};
type Profile = {
  customer: Customer;
  orders: { id: string; order_number: string; status: string; total: number; items: number; created_at: string; void_reason: string | null }[];
  pos: { id: string; tx_number: string; status: string; total: number; items: number; created_at: string }[];
  returns: { id: string; ref_number: string; type: string; status: string; refund_amount: number; created_at: string }[];
};

const taka = (n: number) => `৳${Math.round(n || 0).toLocaleString()}`;
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
const ago = (d: number | null) => (d === null ? "never bought" : d === 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`);

const CHANNEL_BADGE: Record<Channel, { text: string; cls: string }> = {
  online: { text: "Online", cls: "border-sky-200 bg-sky-50 text-sky-700" },
  shop: { text: "Shop", cls: "border-violet-200 bg-violet-50 text-violet-700" },
  both: { text: "Online + Shop", cls: "border-teal-200 bg-teal-50 text-teal-700" },
  none: { text: "No purchase", cls: "border-slate-200 bg-slate-50 text-slate-500" },
};

const STATUS_TONE: Record<string, string> = {
  delivered: "text-emerald-700", cancelled: "text-rose-600", fake: "text-red-700", duplicate: "text-stone-600",
  returned: "text-yellow-700", refunded: "text-pink-700", shipped: "text-purple-700",
};

const field = "w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-400";
const lbl = "mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500";

/**
 * Every customer, worked out live from website orders and shop (POS) sales
 * by phone number. Hand-entered details and notes are kept on top.
 */
export default function CustomersCrmPage() {
  const [rows, setRows] = useState<Customer[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState("");
  const [flag, setFlag] = useState("");
  const [sort, setSort] = useState("spend");
  const [inactiveDays, setInactiveDays] = useState(90);
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const p = new URLSearchParams();
      if (query) p.set("search", query);
      if (channel) p.set("channel", channel);
      if (flag) p.set("flag", flag);
      p.set("sort", sort);
      p.set("inactive_days", String(inactiveDays));
      const r = await fetch(`${API}/crm-customers?${p}`, { cache: "no-store" });
      if (!r.ok) throw new Error(`Server returned ${r.status}`);
      const d = await r.json();
      setRows(Array.isArray(d?.rows) ? d.rows : []);
      setSummary(d?.summary ?? null);
      setShown(PAGE);
    } catch (e: any) {
      setError(e?.message ?? "Could not load customers.");
    } finally {
      setLoading(false);
    }
  }, [query, channel, flag, sort, inactiveDays]);

  useEffect(() => { load(); }, [load]);

  // Search as you type, without a request per keystroke.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-xs font-semibold transition ${active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`;

  const cards = summary ? [
    { label: "Customers", value: summary.customers.toLocaleString(), sub: `${summary.buyers} have bought`, onClick: () => { setChannel(""); setFlag(""); } },
    { label: "Repeat buyers", value: summary.repeat.toLocaleString(), sub: "2 or more purchases", onClick: () => setFlag("repeat") },
    { label: "Online / Shop / Both", value: `${summary.online_only} / ${summary.shop_only} / ${summary.both}`, sub: "Where they buy", onClick: () => setChannel("both") },
    { label: "New in 30 days", value: summary.new_30_days.toLocaleString(), sub: "First seen recently", onClick: () => setSort("newest") },
    { label: "Fake order history", value: summary.fake_history.toLocaleString(), sub: "Check before confirming COD", onClick: () => setFlag("fake") },
    { label: "Total spend", value: taka(summary.total_spend), sub: "Delivered online + shop sales", onClick: () => setSort("spend") },
  ] : [];

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-slate-950 px-6 py-5 text-white">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-teal-400">Retail &amp; Online</p>
            <h1 className="mt-1 text-2xl font-semibold">Customers CRM</h1>
            <p className="mt-1 text-sm text-slate-400">Built automatically from website orders and shop (POS) sales, matched by phone number.</p>
          </div>
          <button onClick={() => setAdding(true)} className="rounded-xl bg-teal-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-600">+ Add customer</button>
        </header>

        {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

        {summary && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {cards.map((c) => (
              <button key={c.label} type="button" onClick={c.onClick} className="rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:shadow-md">
                <p className="text-xs text-slate-500">{c.label}</p>
                <p className="mt-1 text-xl font-bold text-slate-900">{c.value}</p>
                <p className="mt-1 text-[11px] text-slate-400">{c.sub}</p>
              </button>
            ))}
          </div>
        )}

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center gap-3">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone or email…" className={`${field} max-w-sm`} />
            <select value={sort} onChange={(e) => setSort(e.target.value)} className={`${field} w-auto`}>
              <option value="spend">Highest spend</option>
              <option value="orders">Most purchases</option>
              <option value="recent">Recently active</option>
              <option value="newest">Newest customers</option>
              <option value="inactive">Longest since last purchase</option>
              <option value="name">Name A–Z</option>
            </select>
            <span className="ml-auto text-xs text-slate-500">{loading ? "Loading…" : `${rows.length.toLocaleString()} customer${rows.length === 1 ? "" : "s"}`}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[["", "All"], ["online", "Online only"], ["shop", "Shop only"], ["both", "Online + Shop"]].map(([v, t]) => (
              <button key={v} onClick={() => setChannel(v)} className={chip(channel === v)}>{t}</button>
            ))}
            <span className="mx-2 h-5 w-px bg-slate-200" />
            {[["", "Any"], ["repeat", "Repeat buyers"], ["inactive", `Not bought in ${inactiveDays}+ days`], ["never_bought", "Never bought"], ["fake", "Fake history"], ["high_cancel", "Cancels a lot"]].map(([v, t]) => (
              <button key={v} onClick={() => setFlag(v)} className={chip(flag === v)}>{t}</button>
            ))}
            {flag === "inactive" && (
              <select value={inactiveDays} onChange={(e) => setInactiveDays(Number(e.target.value))} className="rounded-lg border border-slate-200 px-2 py-1 text-xs">
                {[30, 60, 90, 180, 365].map((d) => <option key={d} value={d}>{d} days</option>)}
              </select>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          {loading && rows.length === 0 ? (
            <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />)}</div>
          ) : rows.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-slate-500">No customers match.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr>
                  {["Customer", "Where", "Online orders", "Shop", "Total spend", "Last purchase", ""].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.slice(0, shown).map((c) => (
                  <tr key={c.phone} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => setOpen(c.phone)} className="text-left font-semibold text-slate-900 hover:underline">{c.name}</button>
                      <p className="text-xs tabular-nums text-slate-500">{c.phone}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {c.flags.repeat && <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">Repeat</span>}
                        {c.flags.fake_history && <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">⚠ Fake history</span>}
                        {c.flags.high_cancel && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">Cancels a lot</span>}
                        {c.notes && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600" title={c.notes}>Note</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${CHANNEL_BADGE[c.channel].cls}`}>{CHANNEL_BADGE[c.channel].text}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {c.online.orders ? (
                        <>
                          <b className="text-slate-900">{c.online.orders}</b> · <span className="text-emerald-700">{c.online.delivered} delivered</span>
                          {c.online.open > 0 && <> · {c.online.open} open</>}
                          {c.online.cancelled > 0 && <> · <span className="text-rose-600">{c.online.cancelled} cancelled</span></>}
                          {c.online.fake > 0 && <> · <span className="font-semibold text-red-700">{c.online.fake} fake</span></>}
                          {c.online.returned > 0 && <> · {c.online.returned} returned</>}
                        </>
                      ) : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {c.shop.sales ? <><b className="text-slate-900">{c.shop.sales}</b> sale{c.shop.sales === 1 ? "" : "s"}</> : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums text-slate-900">{taka(c.total_spend)}</td>
                    <td className="px-4 py-3 text-xs">
                      <p className="text-slate-700">{day(c.last_purchase)}</p>
                      <p className={c.days_since_purchase !== null && c.days_since_purchase >= inactiveDays ? "text-amber-700" : "text-slate-400"}>{ago(c.days_since_purchase)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => setOpen(c.phone)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50">View</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {rows.length > shown && (
            <div className="border-t border-slate-100 p-3 text-center">
              <button onClick={() => setShown((s) => s + PAGE)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                Show more ({rows.length - shown} left)
              </button>
            </div>
          )}
        </div>
      </div>

      {open && <CustomerPanel phone={open} onClose={() => setOpen(null)} onSaved={load} />}
      {adding && <AddCustomer onClose={() => setAdding(false)} onSaved={(phone) => { setAdding(false); load(); setOpen(phone); }} />}
    </div>
  );
}

// ── One customer ────────────────────────────────────────────────────────────

function CustomerPanel({ phone, onClose, onSaved }: { phone: string; onClose: () => void; onSaved: () => void }) {
  const [p, setP] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", address: "", notes: "" });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`${API}/crm-customers/profile/${encodeURIComponent(phone)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Profile) => {
        if (!live) return;
        setP(d);
        setForm({ name: d.customer.name ?? "", email: d.customer.email ?? "", address: d.customer.address ?? "", notes: d.customer.notes ?? "" });
      })
      .catch(() => live && setError("Could not load this customer."));
    return () => { live = false; };
  }, [phone]);

  // Online orders and shop sales on one timeline, newest first.
  const timeline = useMemo(() => {
    if (!p) return [];
    return [
      ...p.orders.map((o) => ({ kind: "online" as const, at: o.created_at, o })),
      ...p.pos.map((s) => ({ kind: "shop" as const, at: s.created_at, s })),
      ...p.returns.map((r) => ({ kind: "return" as const, at: r.created_at, r })),
    ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  }, [p]);

  async function save() {
    setSaving(true); setMsg(null);
    try {
      const r = await fetch(`${API}/crm-customers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, ...form }),
      });
      if (!r.ok) throw new Error();
      setMsg("Saved.");
      onSaved();
    } catch {
      setMsg("Could not save.");
    } finally { setSaving(false); }
  }

  const c = p?.customer;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <aside className="h-full w-full max-w-2xl overflow-y-auto bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <p className="text-lg font-semibold text-slate-900">{c?.name ?? phone}</p>
            <p className="text-xs tabular-nums text-slate-500">{phone}</p>
          </div>
          <button onClick={onClose} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">Close ✕</button>
        </div>

        {error && <p className="m-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
        {!p && !error && <div className="m-5 h-40 animate-pulse rounded-2xl bg-slate-100" />}

        {c && (
          <div className="space-y-5 p-5">
            {c.flags.fake_history && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                ⚠ This number has {c.online.fake} order{c.online.fake === 1 ? "" : "s"} marked fake. Confirm by phone before shipping a COD order.
              </p>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Total spend", taka(c.total_spend)],
                ["Purchases", String(c.purchases)],
                ["Last purchase", ago(c.days_since_purchase)],
                ["Customer since", day(c.first_seen)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">{k}</p>
                  <p className="mt-0.5 font-semibold text-slate-900">{v}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              Online: {c.online.orders} order(s) — {c.online.delivered} delivered ({taka(c.online.spend)}), {c.online.open} open,{" "}
              {c.online.cancelled} cancelled, {c.online.fake} fake, {c.online.returned} returned · Shop: {c.shop.sales} sale(s) ({taka(c.shop.spend)})
              {c.shop.refunds > 0 && <>, refunds {taka(c.shop.refunds)}</>}
            </p>

            <div className="space-y-3 rounded-2xl border border-slate-200 p-4">
              <p className="text-sm font-semibold text-slate-900">Details &amp; note</p>
              <p className="text-[11px] text-slate-400">Filled from the latest order. Changes here are kept for the CRM only — orders are never changed.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label><span className={lbl}>Name</span><input className={field} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
                <label><span className={lbl}>Email</span><input className={field} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
              </div>
              <label className="block"><span className={lbl}>Address</span><input className={field} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
              <label className="block"><span className={lbl}>Note</span>
                <textarea rows={3} className={`${field} resize-y`} placeholder="e.g. Prefers tan colour, size 42. Calls after 6 pm." value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </label>
              <div className="flex items-center gap-3">
                <button onClick={save} disabled={saving} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-50">{saving ? "Saving…" : "Save"}</button>
                {msg && <span className="text-xs text-slate-500">{msg}</span>}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200">
              <p className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">History ({timeline.length})</p>
              {timeline.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-slate-400">No orders or shop sales yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {timeline.map((t) => (
                    <li key={`${t.kind}-${t.kind === "online" ? t.o.id : t.kind === "shop" ? t.s.id : t.r.id}`} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                      <span className={`w-14 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-semibold ${
                        t.kind === "online" ? "bg-sky-50 text-sky-700" : t.kind === "shop" ? "bg-violet-50 text-violet-700" : "bg-amber-50 text-amber-800"}`}>
                        {t.kind === "online" ? "Online" : t.kind === "shop" ? "Shop" : "Return"}
                      </span>
                      <div className="min-w-0 flex-1">
                        {t.kind === "online" ? (
                          <>
                            <Link href={`/orders/${t.o.id}`} className="font-semibold text-slate-900 hover:underline">#{t.o.order_number}</Link>
                            <span className={`ml-2 text-xs font-semibold ${STATUS_TONE[statusOf(t.o.status)] ?? "text-slate-600"}`}>{ORDER_STATUS_LABEL[statusOf(t.o.status)]}</span>
                            <p className="text-[11px] text-slate-400">{t.o.items} item(s){t.o.void_reason ? ` · ${t.o.void_reason}` : ""}</p>
                          </>
                        ) : t.kind === "shop" ? (
                          <>
                            <span className="font-semibold text-slate-900">{t.s.tx_number}</span>
                            {t.s.status !== "completed" && <span className="ml-2 text-xs text-slate-500">{t.s.status}</span>}
                            <p className="text-[11px] text-slate-400">{t.s.items} item(s)</p>
                          </>
                        ) : (
                          <>
                            <span className="font-semibold text-slate-900">{t.r.ref_number}</span>
                            <span className="ml-2 text-xs text-slate-500">{t.r.type} · {t.r.status}</span>
                          </>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-semibold tabular-nums text-slate-900">
                          {t.kind === "online" ? taka(t.o.total) : t.kind === "shop" ? taka(t.s.total) : `−${taka(t.r.refund_amount)}`}
                        </p>
                        <p className="text-[11px] text-slate-400">{day(t.at)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

// ── Add by hand (e.g. a phone enquiry with no order yet) ────────────────────

function AddCustomer({ onClose, onSaved }: { onClose: () => void; onSaved: (phone: string) => void }) {
  const [form, setForm] = useState({ name: "", phone: "", email: "", address: "", notes: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true); setError(null);
    try {
      const r = await fetch(`${API}/crm-customers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(Array.isArray(d?.message) ? d.message.join(", ") : d?.message || "Could not save.");
      onSaved(d.phone);
    } catch (err: any) {
      setError(err?.message ?? "Could not save.");
    } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="w-full max-w-lg space-y-3 rounded-2xl bg-white p-5 shadow-2xl">
        <p className="text-lg font-semibold text-slate-900">Add customer</p>
        <p className="text-xs text-slate-500">For someone who has not ordered yet. If the phone number already has orders, the details are added to that customer.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className={lbl}>Name *</span><input required className={field} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label><span className={lbl}>Phone *</span><input required className={field} inputMode="tel" placeholder="01XXXXXXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
        </div>
        <label className="block"><span className={lbl}>Email</span><input className={field} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label className="block"><span className={lbl}>Address</span><input className={field} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
        <label className="block"><span className={lbl}>Note</span><textarea rows={2} className={field} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
        {error && <p className="text-xs text-rose-600">{error}</p>}
        <div className="flex gap-2">
          <button disabled={saving} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-50">{saving ? "Saving…" : "Save"}</button>
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">Cancel</button>
        </div>
      </form>
    </div>
  );
}
