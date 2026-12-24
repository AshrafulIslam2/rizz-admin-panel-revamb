"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { METHODS, METHOD_LABEL, WClient, WPayment, call, day, field, taka } from "@/lib/wholesale";

/** Every payment received from wholesale clients. Void payments stay listed. */
export default function WholesalePaymentsPage() {
  const [rows, setRows] = useState<WPayment[]>([]);
  const [clients, setClients] = useState<WClient[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [clientId, setClientId] = useState("");
  const [method, setMethod] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { call<WClient[]>("/wholesale/clients").then(setClients).catch(() => {}); }, []);
  useEffect(() => {
    const p = new URLSearchParams();
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    if (clientId) p.set("client_id", clientId);
    if (method) p.set("method", method);
    call<WPayment[]>(`/wholesale/payments?${p}`).then(setRows).catch((e) => setError(e.message));
  }, [from, to, clientId, method]);

  const live = rows.filter((r) => !r.voided_at);
  const total = live.reduce((t, r) => t + r.amount, 0);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="rounded-2xl bg-slate-950 px-6 py-5 text-white">
          <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-teal-400">Wholesale</p>
          <h1 className="mt-1 text-2xl font-semibold">Payment History</h1>
          <p className="mt-1 text-sm text-slate-400">{live.length} payment(s) · {taka(total)} received{rows.length > live.length ? ` · ${rows.length - live.length} void` : ""}</p>
        </header>
        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <label className="text-xs text-slate-500">From<input type="date" className={`${field} mt-1`} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="text-xs text-slate-500">To<input type="date" className={`${field} mt-1`} value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <label className="min-w-[200px] text-xs text-slate-500">Client
            <select className={`${field} mt-1`} value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">All clients</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-500">Method
            <select className={`${field} mt-1`} value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="">All</option>
              {METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
            </select>
          </label>
        </div>
        {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>{["Date", "Invoice", "Client", "Method", "Reference", "Amount", "Note"].map((h) => <th key={h} className="px-4 py-3 text-left">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">No payments.</td></tr>}
              {rows.map((p) => (
                <tr key={p.id} className={p.voided_at ? "opacity-50" : ""}>
                  <td className="px-4 py-2 text-xs">{day(p.paid_at)}</td>
                  <td className="px-4 py-2"><Link href={`/wholesale/invoices/${p.invoice?.id ?? p.invoice_id}`} className="font-mono font-semibold hover:underline">{p.invoice?.invoice_number}</Link></td>
                  <td className="px-4 py-2">{p.invoice?.client_name}<span className="block text-[11px] text-slate-400">{p.invoice?.business_name}</span></td>
                  <td className="px-4 py-2">{METHOD_LABEL[p.method] ?? p.method}</td>
                  <td className="px-4 py-2 text-xs">{p.reference ?? "—"}</td>
                  <td className={`px-4 py-2 font-semibold tabular-nums ${p.voided_at ? "line-through" : ""}`}>{taka(p.amount)}</td>
                  <td className="px-4 py-2 text-xs text-slate-500">{p.voided_at ? `Void — ${p.void_reason}` : p.note ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
