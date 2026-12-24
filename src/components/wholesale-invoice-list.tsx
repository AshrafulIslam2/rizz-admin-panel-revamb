"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { STATUS, WClient, WInvoice, btn, call, day, field, taka } from "@/lib/wholesale";

type Dash = { sales: number; received: number; due: number; pairs: number; clients: number; invoices: number; cleared: number; partial: number; unpaid: number; cancelled: number };

const TABS = [
  ["all", "All"], ["outstanding", "Due invoices"], ["due", "Unpaid"], ["partial", "Partial paid"], ["cleared", "Cleared"], ["cancelled", "Cancelled"],
] as const;

/** Wholesale dashboard + every invoice, with search and filters. */
export default function WholesaleInvoiceList({ initialStatus = "all" }: { initialStatus?: string }) {
  const [status, setStatus] = useState<string>(initialStatus);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [clientId, setClientId] = useState("");
  const [clients, setClients] = useState<WClient[]>([]);
  const [rows, setRows] = useState<WInvoice[]>([]);
  const [dash, setDash] = useState<Dash | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call<WClient[]>("/wholesale/clients").then(setClients).catch(() => {});
  }, []);
  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 300); return () => clearTimeout(t); }, [search]);

  useEffect(() => {
    setLoading(true); setError(null);
    const p = new URLSearchParams();
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    if (clientId) p.set("client_id", clientId);
    const list = new URLSearchParams(p);
    list.set("status", status);
    if (q) list.set("search", q);
    Promise.all([call<WInvoice[]>(`/wholesale/invoices?${list}`), call<Dash>(`/wholesale/dashboard?${p}`)])
      .then(([r, d]) => { setRows(r); setDash(d); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [status, q, from, to, clientId]);

  const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs font-semibold ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600"}`;

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-slate-950 px-6 py-5 text-white">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-teal-400">Wholesale</p>
            <h1 className="mt-1 text-2xl font-semibold">Wholesale Invoices</h1>
            <p className="mt-1 text-sm text-slate-400">Invoices, payments and dues for wholesale clients. Stock is not changed.</p>
          </div>
          <Link href="/wholesale/invoices/new" className="rounded-xl bg-teal-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-600">+ Generate invoice</Link>
        </header>

        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <label className="text-xs text-slate-500">From<input type="date" className={`${field} mt-1`} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="text-xs text-slate-500">To<input type="date" className={`${field} mt-1`} value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <label className="min-w-[220px] text-xs text-slate-500">Client
            <select className={`${field} mt-1`} value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">All clients</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.business_name ? ` — ${c.business_name}` : ""}</option>)}
            </select>
          </label>
          {(from || to || clientId) && <button onClick={() => { setFrom(""); setTo(""); setClientId(""); }} className={btn}>Clear</button>}
        </div>

        {dash && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ["Total wholesale sales", taka(dash.sales), `${dash.pairs.toLocaleString()} pairs`],
              ["Total received", taka(dash.received), ""],
              ["Total outstanding due", taka(dash.due), ""],
              ["Wholesale clients", String(dash.clients), ""],
              ["Total invoices", String(dash.invoices), dash.cancelled ? `${dash.cancelled} cancelled (not counted)` : ""],
              ["Cleared", String(dash.cleared), ""],
              ["Partial paid", String(dash.partial), ""],
              ["Due (nothing paid)", String(dash.unpaid), ""],
            ].map(([k, v, sub]) => (
              <div key={k} className={`rounded-2xl border p-4 ${k === "Total outstanding due" && dash.due > 0 ? "border-rose-200 bg-rose-50" : "border-slate-200 bg-white"}`}>
                <p className="text-xs text-slate-500">{k}</p>
                <p className="mt-1 text-xl font-bold text-slate-900">{v}</p>
                {sub && <p className="text-[11px] text-slate-400">{sub}</p>}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {TABS.map(([k, t]) => <button key={k} onClick={() => setStatus(k)} className={chip(status === k)}>{t}</button>)}
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice no., client, shop, phone…" className={`${field} ml-auto max-w-xs`} />
        </div>

        {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>{["Invoice no.", "Date", "Client", "Pairs", "Total", "Received", "Due", "Status", ""].map((h) => <th key={h} className="px-4 py-3 text-left">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && rows.length === 0 && <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>}
              {!loading && rows.length === 0 && <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-400">No invoices.</td></tr>}
              {rows.map((i) => (
                <tr key={i.id} className={`hover:bg-slate-50 ${i.status === "cancelled" ? "opacity-60" : ""}`}>
                  <td className="px-4 py-3"><Link href={`/wholesale/invoices/${i.id}`} className="font-mono font-semibold text-slate-900 hover:underline">{i.invoice_number}</Link></td>
                  <td className="px-4 py-3 text-xs text-slate-500">{day(i.invoice_date)}</td>
                  <td className="px-4 py-3"><p className="font-medium">{i.client_name}</p><p className="text-[11px] text-slate-500">{i.business_name ?? ""} {i.client_phone}</p></td>
                  <td className="px-4 py-3 tabular-nums">{i.pairs}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{taka(i.grand_total)}</td>
                  <td className="px-4 py-3 tabular-nums text-emerald-700">{taka(i.received)}</td>
                  <td className={`px-4 py-3 font-semibold tabular-nums ${i.due > 0 ? "text-rose-600" : "text-slate-400"}`}>{taka(i.due)}</td>
                  <td className="px-4 py-3"><span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS[i.pay_status].cls}`}>{STATUS[i.pay_status].text}</span></td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <Link href={`/wholesale/invoices/${i.id}`} className={btn}>View / Pay</Link>
                    {i.status !== "cancelled" && <Link href={`/wholesale/invoices/${i.id}/edit`} className={`${btn} ml-2`}>Edit</Link>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
