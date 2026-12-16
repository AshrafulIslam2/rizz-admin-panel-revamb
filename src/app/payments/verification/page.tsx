"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CLIENT_API_BASE } from "@/lib/api-base";

const API = CLIENT_API_BASE;

type Payment = {
  id: string;
  amount: number;
  sender_number: string;
  trx_id: string;
  status: "verifying" | "approved" | "rejected";
  approved_amount: number | null;
  reject_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  trx_seen: number;
  order: {
    id: string;
    order_number: string;
    tracking_code: string | null;
    customer_name: string;
    customer_phone: string;
    total: number;
    advance_amount: number;
    amount_paid: number;
    status: string;
    payment_deadline: string | null;
  };
};

const REJECT_REASONS = [
  "TrxID not found in bKash statement",
  "Amount does not match",
  "Sender number does not match",
  "Payment sent to wrong number",
  "Other",
];

const TABS = [
  { key: "verifying", label: "Verifying" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All" },
] as const;

const taka = (n: unknown) => `৳${(Number(n) || 0).toLocaleString()}`;
const dt = (v: unknown) => (v ? new Date(v as string).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "—");
const input = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-400";

function Copy({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(text); } catch { /* http */ } setOk(true); setTimeout(() => setOk(false), 1200); }}
      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${ok ? "border-emerald-300 text-emerald-700" : "border-slate-200 text-slate-500 hover:bg-slate-50"}`}>
      {ok ? "✓" : "Copy"}
    </button>
  );
}

/**
 * Check each bKash advance against the bKash statement, then approve or
 * reject it. Approving moves a waiting order to Approved; rejecting shows the
 * reason to the customer and lets them pay again.
 */
export default function PaymentVerificationPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("verifying");
  const [rows, setRows] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [reasonNote, setReasonNote] = useState("");
  const [amounts, setAmounts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API}/order-payments?status=${tab}`, { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      setRows(await r.json());
    } catch {
      setMsg({ ok: false, text: "Could not load payments." });
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => { load(); }, [load]);

  async function act(id: string, path: "approve" | "reject", body: unknown, okText: string) {
    setBusy(id); setMsg(null);
    try {
      const r = await fetch(`${API}/order-payments/${id}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(Array.isArray(d?.message) ? d.message.join(", ") : d?.message || "Failed.");
      setMsg({ ok: true, text: okText });
      setRejecting(null); setReason(""); setReasonNote("");
      await load();
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message ?? "Failed." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-slate-950 px-6 py-5 text-white">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-teal-400">Online Orders</p>
            <h1 className="mt-1 text-2xl font-semibold">Payment Verification</h1>
            <p className="mt-1 text-sm text-slate-400">Match each TrxID, sender number and amount with your bKash statement before approving.</p>
          </div>
          <Link href="/payments/settings" className="rounded-full border border-white/20 px-4 py-2 text-xs font-semibold hover:bg-white/10">Payment Settings</Link>
        </header>

        {msg && (
          <div className={`rounded-2xl border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>{msg.text}</div>
        )}

        <div className="flex gap-1.5">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${tab === t.key ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}>
              {t.label}{tab === t.key && !loading ? ` (${rows.length})` : ""}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
        ) : rows.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
            {tab === "verifying" ? "No payments waiting. ✓" : "Nothing here."}
          </p>
        ) : (
          <div className="space-y-3">
            {rows.map((p) => {
              const o = p.order;
              const due = Math.max(0, (Number(o.advance_amount) || 0) - (Number(o.amount_paid) || 0));
              const mismatch = p.status === "verifying" && Math.abs(Number(p.amount) - due) > 0.5;
              return (
                <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="grid gap-4 md:grid-cols-[1.1fr_1fr_1fr_auto] md:items-start">
                    <div>
                      <Link href={`/orders/${o.id}`} className="text-sm font-bold text-slate-900 hover:underline">#{o.order_number}</Link>
                      <p className="text-sm text-slate-700">{o.customer_name}</p>
                      <p className="text-xs tabular-nums text-slate-500">{o.customer_phone}</p>
                      <p className="mt-1 text-[11px] text-slate-400">Order total {taka(o.total)} · status {o.status.replace(/_/g, " ")}</p>
                    </div>

                    <div className="space-y-1 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500">TrxID</span>
                        <span className="font-mono font-semibold text-slate-900">{p.trx_id}</span>
                        <Copy text={p.trx_id} />
                      </div>
                      {p.trx_seen > 1 && <p className="text-[11px] font-semibold text-amber-700">⚠ This TrxID was submitted {p.trx_seen} times</p>}
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500">From</span>
                        <span className="tabular-nums text-slate-900">{p.sender_number}</span>
                        <Copy text={p.sender_number} />
                      </div>
                      <p className="text-[11px] text-slate-400">Submitted {dt(p.created_at)}</p>
                    </div>

                    <div className="space-y-1 text-sm">
                      <p><span className="text-xs text-slate-500">Sent</span> <b className="tabular-nums">{taka(p.amount)}</b></p>
                      <p><span className="text-xs text-slate-500">Advance due</span> <span className="tabular-nums">{taka(due)}</span></p>
                      {mismatch && <p className="text-[11px] font-semibold text-amber-700">Amount differs from the advance due</p>}
                      {o.payment_deadline && p.status === "verifying" && (
                        <p className="text-[11px] text-slate-400">Deadline {dt(o.payment_deadline)} (paused while verifying)</p>
                      )}
                    </div>

                    <div className="flex flex-col items-stretch gap-2 md:w-48">
                      {p.status === "verifying" ? (
                        <>
                          <input className={input} inputMode="decimal" placeholder={`Credit ${p.amount}`}
                            value={amounts[p.id] ?? ""} onChange={(e) => setAmounts((a) => ({ ...a, [p.id]: e.target.value.replace(/[^\d.]/g, "") }))} />
                          <button type="button" disabled={busy === p.id}
                            onClick={() => act(p.id, "approve", {
                              amount: amounts[p.id] ? Number(amounts[p.id]) : undefined,
                              changed_by: "admin",
                            }, `Approved ${o.order_number}. The order is now Approved.`)}
                            className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">
                            {busy === p.id ? "Working…" : "Approve"}
                          </button>
                          <button type="button" disabled={busy === p.id} onClick={() => { setRejecting(rejecting === p.id ? null : p.id); setReason(""); setReasonNote(""); }}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50">
                            Reject
                          </button>
                        </>
                      ) : (
                        <div className="text-right text-xs">
                          <span className={`inline-block rounded-full border px-2.5 py-0.5 font-semibold ${p.status === "approved" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
                            {p.status === "approved" ? `Approved ${taka(p.approved_amount ?? p.amount)}` : "Rejected"}
                          </span>
                          {p.reject_reason && <p className="mt-1 text-rose-700">{p.reject_reason}</p>}
                          <p className="mt-1 text-slate-400">{p.reviewed_by ?? "—"} · {dt(p.reviewed_at)}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {rejecting === p.id && (
                    <div className="mt-4 grid gap-3 rounded-xl border-2 border-rose-200 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                      <label>
                        <span className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">Reason (customer sees this)</span>
                        <select className={input} value={reason} onChange={(e) => setReason(e.target.value)}>
                          <option value="">— Select —</option>
                          {REJECT_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                        </select>
                      </label>
                      <label>
                        <span className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">Detail (optional)</span>
                        <input className={input} value={reasonNote} onChange={(e) => setReasonNote(e.target.value)} placeholder="e.g. received ৳500, not ৳1000" />
                      </label>
                      <button type="button" disabled={!reason || busy === p.id}
                        onClick={() => act(p.id, "reject", { reason: reasonNote ? `${reason} — ${reasonNote}` : reason, changed_by: "admin" }, `Rejected. ${o.order_number} can pay again.`)}
                        className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-40">
                        Confirm reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
