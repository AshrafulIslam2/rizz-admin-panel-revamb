"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import {
  METHODS, METHOD_LABEL, STATUS, WInvoice, btn, call, day, dozenText, field, lbl, taka, todayDhaka,
} from "@/lib/wholesale";

const LOGO = "https://rizzleather.com/assets/images/rizz.png";

type Branding = { contact_location?: string; contact_whatsapp_display?: string; contact_email?: string };

/**
 * One wholesale invoice: A4 print / PDF layout, payments and history.
 * "Download PDF" uses the browser's print dialog → "Save as PDF".
 */
export default function WholesaleInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [inv, setInv] = useState<WInvoice | null>(null);
  const [brand, setBrand] = useState<Branding>({});
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pay, setPay] = useState({ amount: "", method: "cash", paid_at: todayDhaka(), reference: "", note: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    call<WInvoice>(`/wholesale/invoices/${id}`).then(setInv).catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => {
    load();
    call<Branding>("/branding").then((b) => setBrand(b ?? {})).catch(() => {});
  }, [load]);

  async function receive() {
    setBusy(true); setMsg(null);
    try {
      const r = await call<WInvoice>(`/wholesale/invoices/${id}/payments`, "POST", { ...pay, amount: Number(pay.amount) });
      setInv(r);
      setMsg({ ok: true, text: `Received ${taka(Number(pay.amount))}. Due now ${taka(r.due)}.` });
      setPay({ amount: "", method: "cash", paid_at: todayDhaka(), reference: "", note: "" });
    } catch (e: any) { setMsg({ ok: false, text: e.message }); } finally { setBusy(false); }
  }

  async function voidPayment(pid: string) {
    const reason = prompt("Why is this payment void? (e.g. entered by mistake, refunded)");
    if (!reason) return;
    try { setInv(await call<WInvoice>(`/wholesale/payments/${pid}/void`, "POST", { reason })); } catch (e: any) { setMsg({ ok: false, text: e.message }); }
  }

  async function cancel() {
    const reason = prompt("Why cancel this invoice?");
    if (!reason) return;
    try { setInv(await call<WInvoice>(`/wholesale/invoices/${id}/cancel`, "POST", { reason })); setMsg({ ok: true, text: "Invoice cancelled." }); }
    catch (e: any) { setMsg({ ok: false, text: e.message }); }
  }

  if (error) return <div className="p-8"><p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p></div>;
  if (!inv) return <div className="p-8"><div className="h-96 animate-pulse rounded-2xl bg-slate-100" /></div>;

  const st = STATUS[inv.pay_status];
  const live = inv.status !== "cancelled";
  const addresses = (brand.contact_location ?? "Chattogram, Bangladesh").split("\n").map((a) => a.trim()).filter(Boolean);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      {/* Print only the invoice, on A4 */}
      <style>{`
        @media print {
          @page { size: A4; margin: 10mm; }
          body * { visibility: hidden !important; }
          #invoice-sheet, #invoice-sheet * { visibility: visible !important; }
          #invoice-sheet { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none !important; border: 0 !important; padding: 0 !important; }
          #invoice-sheet img { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/wholesale/invoices" className="mr-auto text-sm font-semibold text-teal-700 hover:underline">← All invoices</Link>
          {live && <Link href={`/wholesale/invoices/${id}/edit`} className={btn}>Edit</Link>}
          <button onClick={() => window.print()} className={btn}>Print</button>
          <button onClick={() => { setMsg({ ok: true, text: "In the print window choose “Save as PDF” as the printer." }); setTimeout(() => window.print(), 300); }}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">Download PDF</button>
          {live && inv.received === 0 && <button onClick={cancel} className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100">Cancel invoice</button>}
        </div>

        {msg && <div className={`rounded-xl border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>{msg.text}</div>}

        {/* ── The invoice (A4) ── */}
        <div id="invoice-sheet" className="mx-auto max-w-[794px] rounded-2xl border border-slate-200 bg-white p-8 text-[12px] text-slate-800 shadow-sm">
          <div className="flex items-start justify-between gap-6 border-b-2 border-slate-900 pb-4">
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={LOGO} alt="RIZZ" className="h-12 w-auto object-contain" />
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-amber-700">Pure Leather. Pure Prestige.</p>
              <div className="mt-2 text-[10px] leading-snug text-slate-500">
                {addresses.map((a) => <p key={a}>{a}</p>)}
                <p>{brand.contact_whatsapp_display ?? "+880 175 051 4197"} · {brand.contact_email ?? "rizzleatherbd@gmail.com"} · rizzleather.com</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold tracking-wide text-slate-900">INVOICE</p>
              <p className="text-[10px] uppercase tracking-widest text-slate-500">Wholesale</p>
              <p className="mt-2 font-mono text-sm font-bold">{inv.invoice_number}</p>
              <p className="text-slate-600">Date: {day(inv.invoice_date)}</p>
              <span className={`mt-2 inline-block rounded-full border px-3 py-0.5 text-[10px] font-bold uppercase ${st.cls}`}>{st.text}</span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-6">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-widest text-slate-400">Bill to</p>
              <p className="mt-1 text-sm font-bold">{inv.client_name}</p>
              {inv.business_name && <p className="font-medium">{inv.business_name}</p>}
              <p>{inv.client_phone}</p>
              {inv.client_address && <p className="text-slate-600">{inv.client_address}</p>}
            </div>
            {inv.status === "cancelled" && (
              <div className="rounded-lg border border-rose-300 p-2 text-rose-700">
                <p className="font-bold">CANCELLED</p>
                {inv.cancel_reason && <p className="text-[11px]">{inv.cancel_reason}</p>}
              </div>
            )}
          </div>

          <table className="mt-5 w-full border-collapse">
            <thead>
              <tr className="border-y border-slate-300 bg-slate-50 text-left text-[10px] uppercase tracking-wide text-slate-500">
                <th className="py-1.5 pl-2">#</th><th className="py-1.5">Image</th><th className="py-1.5">Product</th><th className="py-1.5">Color</th>
                <th className="py-1.5 text-right">Qty (pair)</th><th className="py-1.5 text-right">Unit price</th><th className="py-1.5 pr-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {inv.items.map((l, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="py-1.5 pl-2 text-slate-400">{i + 1}</td>
                  <td className="py-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {l.image ? <img src={l.image} alt="" className="h-9 w-9 rounded object-cover" /> : <div className="h-9 w-9 rounded bg-slate-100" />}
                  </td>
                  <td className="py-1.5"><p className="font-semibold">{l.name}</p>{l.code && <p className="font-mono text-[10px] text-slate-400">{l.code}</p>}</td>
                  <td className="py-1.5">{l.color ?? "—"}</td>
                  <td className="py-1.5 text-right tabular-nums">{l.qty}</td>
                  <td className="py-1.5 text-right tabular-nums">{taka(l.unit_price)}</td>
                  <td className="py-1.5 pr-2 text-right font-semibold tabular-nums">{taka(l.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-300 font-bold">
                <td /><td /><td className="py-1.5">Total</td><td />
                <td className="py-1.5 text-right tabular-nums">{inv.pairs}</td><td /><td className="py-1.5 pr-2 text-right tabular-nums">{taka(inv.subtotal)}</td>
              </tr>
            </tfoot>
          </table>

          <div className="mt-4 grid grid-cols-2 gap-6">
            <div className="text-[11px] text-slate-600">
              <p>Items: <b>{inv.item_count}</b></p>
              <p>Quantity: <b>{inv.pairs} pairs</b> ({dozenText(inv.pairs)})</p>
              {inv.note && <p className="mt-2 whitespace-pre-line"><span className="text-slate-400">Note:</span> {inv.note}</p>}
              {(inv.payments ?? []).filter((p) => !p.voided_at).length > 0 && (
                <div className="mt-3">
                  <p className="text-[9px] font-semibold uppercase tracking-widest text-slate-400">Payments received</p>
                  {(inv.payments ?? []).filter((p) => !p.voided_at).map((p) => (
                    <p key={p.id}>{day(p.paid_at)} · {METHOD_LABEL[p.method] ?? p.method}{p.reference ? ` (${p.reference})` : ""} · <b>{taka(p.amount)}</b></p>
                  ))}
                </div>
              )}
            </div>
            <dl className="space-y-1">
              {[
                ["Subtotal", taka(inv.subtotal)],
                ...(inv.discount ? [["Discount", `− ${taka(inv.discount)}`]] : []),
                ...(inv.delivery_charge ? [["Delivery / transport", `+ ${taka(inv.delivery_charge)}`]] : []),
              ].map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-slate-500">{k}</dt><dd className="tabular-nums">{v}</dd></div>)}
              <div className="flex justify-between border-t border-slate-300 pt-1 text-sm font-bold"><dt>Grand total</dt><dd className="tabular-nums">{taka(inv.grand_total)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Received</dt><dd className="tabular-nums">{taka(inv.received)}</dd></div>
              <div className="flex justify-between rounded bg-slate-900 px-2 py-1 font-bold text-white"><dt>Remaining due</dt><dd className="tabular-nums">{taka(inv.due)}</dd></div>
            </dl>
          </div>

          <div className="mt-14 grid grid-cols-2 gap-10 text-[11px] text-slate-500">
            <div className="border-t border-slate-400 pt-1 text-center">Customer signature</div>
            <div className="border-t border-slate-400 pt-1 text-center">Authorized signature — RIZZ Leather</div>
          </div>
          <p className="mt-6 text-center text-[9px] text-slate-400">Thank you for your business.</p>
        </div>

        {/* ── Receive payment ── */}
        {live && inv.due > 0 && (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-sm font-semibold text-slate-900">Receive payment — {taka(inv.due)} due</p>
            <div className="grid gap-3 sm:grid-cols-5">
              <label><span className={lbl}>Amount (৳)</span>
                <input className={field} inputMode="decimal" value={pay.amount} placeholder={String(inv.due)} onChange={(e) => setPay({ ...pay, amount: e.target.value.replace(/[^\d.]/g, "") })} />
              </label>
              <label><span className={lbl}>Date</span><input type="date" className={field} value={pay.paid_at} onChange={(e) => setPay({ ...pay, paid_at: e.target.value })} /></label>
              <label><span className={lbl}>Method</span>
                <select className={field} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                  {METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
                </select>
              </label>
              <label><span className={lbl}>Transaction ref.</span><input className={field} value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} /></label>
              <label><span className={lbl}>Note</span><input className={field} value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} /></label>
            </div>
            <div className="flex gap-2">
              <button onClick={receive} disabled={busy || !(Number(pay.amount) > 0)} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">
                {busy ? "Saving…" : "Receive payment"}
              </button>
              <button onClick={() => setPay({ ...pay, amount: String(inv.due) })} className={btn}>Full due</button>
            </div>
          </section>
        )}

        {/* ── Payments & history ── */}
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="mb-3 text-sm font-semibold text-slate-900">Payment history</p>
            {(inv.payments ?? []).length === 0 ? <p className="text-sm text-slate-400">No payments yet.</p> : (
              <ul className="divide-y divide-slate-100">
                {[...(inv.payments ?? [])].reverse().map((p) => (
                  <li key={p.id} className={`flex items-center gap-3 py-2 text-sm ${p.voided_at ? "opacity-60" : ""}`}>
                    <span className="flex-1">
                      <b className={`tabular-nums ${p.voided_at ? "line-through" : ""}`}>{taka(p.amount)}</b>
                      <span className="text-xs text-slate-500"> · {METHOD_LABEL[p.method] ?? p.method} · {day(p.paid_at)}{p.reference ? ` · ${p.reference}` : ""}</span>
                      {p.note && <span className="block text-[11px] text-slate-400">{p.note}</span>}
                      {p.voided_at && <span className="block text-[11px] text-rose-600">Void — {p.void_reason}</span>}
                    </span>
                    {!p.voided_at && live && <button onClick={() => voidPayment(p.id)} className="text-[11px] font-semibold text-rose-600 hover:underline">Void</button>}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="mb-3 text-sm font-semibold text-slate-900">Invoice history</p>
            <ul className="space-y-2 text-sm">
              {(inv.history ?? []).map((h) => (
                <li key={h.id} className="border-l-2 border-teal-400 pl-3">
                  <p className="text-slate-800">{h.summary}</p>
                  <p className="text-[11px] text-slate-400">{h.changed_by} · {new Date(h.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
