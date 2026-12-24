"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { METHOD_LABEL, STATUS, WClient, WInvoice, WPayment, btn, call, day, field, lbl, taka } from "@/lib/wholesale";

type Ledger = {
  client: WClient;
  totals: { invoices: number; pairs: number; total: number; received: number; due: number };
  invoices: WInvoice[];
  payments: WPayment[];
};

/** Wholesale clients and each one's ledger: invoices, payments, dues. */
export default function WholesaleClientsPage() {
  const [rows, setRows] = useState<WClient[]>([]);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [form, setForm] = useState<null | { id?: string; name: string; business_name: string; phone: string; address: string; note: string }>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    call<WClient[]>(`/wholesale/clients${search ? `?search=${encodeURIComponent(search)}` : ""}`).then(setRows).catch((e) => setError(e.message));
  }, [search]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  useEffect(() => {
    if (!open) { setLedger(null); return; }
    call<Ledger>(`/wholesale/clients/${open}`).then(setLedger).catch((e) => setError(e.message));
  }, [open]);

  async function save() {
    if (!form) return;
    setError(null);
    try {
      const { id, ...body } = form;
      const saved = id ? await call<WClient>(`/wholesale/clients/${id}`, "PATCH", body) : await call<WClient>("/wholesale/clients", "POST", body);
      setForm(null); load(); setOpen(saved.id);
    } catch (e: any) { setError(e.message); }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-slate-950 px-6 py-5 text-white">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-teal-400">Wholesale</p>
            <h1 className="mt-1 text-2xl font-semibold">Wholesale Clients</h1>
          </div>
          <button onClick={() => setForm({ name: "", business_name: "", phone: "", address: "", note: "" })} className="rounded-xl bg-teal-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-600">+ Add client</button>
        </header>

        {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

        {form && (
          <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
            <label><span className={lbl}>Client name *</span><input className={field} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label><span className={lbl}>Business / shop name</span><input className={field} value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} /></label>
            <label><span className={lbl}>Phone *</span><input className={field} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
            <label><span className={lbl}>Address</span><input className={field} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
            <label className="sm:col-span-2"><span className={lbl}>Note</span><input className={field} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
            <div className="flex gap-2 sm:col-span-2">
              <button onClick={save} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500">Save</button>
              <button onClick={() => setForm(null)} className={btn}>Cancel</button>
            </div>
          </section>
        )}

        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, shop or phone…" className={`${field} max-w-sm`} />

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>{["Client", "Invoices", "Pairs", "Total", "Received", "Due", "Last invoice", ""].map((h) => <th key={h} className="px-4 py-3 text-left">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 && <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">No clients yet — they are added when you make an invoice.</td></tr>}
              {rows.map((c) => (
                <tr key={c.id} className={open === c.id ? "bg-teal-50/50" : "hover:bg-slate-50"}>
                  <td className="px-4 py-3"><p className="font-semibold">{c.name}</p><p className="text-[11px] text-slate-500">{c.business_name ?? ""} {c.phone}</p></td>
                  <td className="px-4 py-3 tabular-nums">{c.invoices}</td>
                  <td className="px-4 py-3 tabular-nums">{c.pairs}</td>
                  <td className="px-4 py-3 tabular-nums">{taka(c.total ?? 0)}</td>
                  <td className="px-4 py-3 tabular-nums text-emerald-700">{taka(c.received ?? 0)}</td>
                  <td className={`px-4 py-3 font-semibold tabular-nums ${(c.due ?? 0) > 0 ? "text-rose-600" : "text-slate-400"}`}>{taka(c.due ?? 0)}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{day(c.last_invoice)}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <button onClick={() => setOpen(open === c.id ? null : c.id)} className={btn}>{open === c.id ? "Close" : "Ledger"}</button>
                    <button onClick={() => setForm({ id: c.id, name: c.name, business_name: c.business_name ?? "", phone: c.phone, address: c.address ?? "", note: c.note ?? "" })} className={`${btn} ml-2`}>Edit</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {ledger && (
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-lg font-semibold text-slate-900">{ledger.client.name}</p>
                <p className="text-sm text-slate-600">{ledger.client.business_name} · {ledger.client.phone}</p>
                {ledger.client.address && <p className="text-xs text-slate-500">{ledger.client.address}</p>}
              </div>
              <Link href="/wholesale/invoices/new" className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500">+ New invoice</Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[["Invoices", String(ledger.totals.invoices)], ["Pairs bought", String(ledger.totals.pairs)], ["Invoiced", taka(ledger.totals.total)], ["Received", taka(ledger.totals.received)], ["Outstanding due", taka(ledger.totals.due)]].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-slate-200 p-3"><p className="text-[11px] text-slate-500">{k}</p><p className="font-bold">{v}</p></div>
              ))}
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
              <div>
                <p className="mb-2 text-sm font-semibold">Invoices</p>
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-100">
                    {ledger.invoices.map((i) => (
                      <tr key={i.id}>
                        <td className="py-2"><Link href={`/wholesale/invoices/${i.id}`} className="font-mono font-semibold hover:underline">{i.invoice_number}</Link><p className="text-[11px] text-slate-400">{day(i.invoice_date)}</p></td>
                        <td className="py-2 text-right tabular-nums">{taka(i.grand_total)}</td>
                        <td className="py-2 text-right tabular-nums text-emerald-700">{taka(i.received)}</td>
                        <td className="py-2 text-right font-semibold tabular-nums text-rose-600">{i.due > 0 ? taka(i.due) : "—"}</td>
                        <td className="py-2 text-right"><span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS[i.pay_status].cls}`}>{STATUS[i.pay_status].text}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold">Payments</p>
                <ul className="divide-y divide-slate-100 text-sm">
                  {ledger.payments.length === 0 && <li className="py-3 text-slate-400">No payments yet.</li>}
                  {ledger.payments.map((p) => (
                    <li key={p.id} className={`flex justify-between py-2 ${p.voided_at ? "opacity-50" : ""}`}>
                      <span>{day(p.paid_at)} · <span className="font-mono text-xs">{p.invoice_number}</span> · {METHOD_LABEL[p.method] ?? p.method}{p.voided_at ? " · void" : ""}</span>
                      <b className={`tabular-nums ${p.voided_at ? "line-through" : ""}`}>{taka(p.amount)}</b>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
