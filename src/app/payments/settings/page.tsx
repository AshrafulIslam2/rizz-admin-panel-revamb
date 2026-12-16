"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CLIENT_API_BASE } from "@/lib/api-base";

const API = CLIENT_API_BASE;

type Settings = {
  mode: "cod" | "partial";
  advance_percent: number;
  bkash_number: string;
  bkash_account_type: string;
  deadline_hours: number;
  reject_grace_hours: number;
};

const input = "w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-400";
const lbl = "mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500";

/**
 * How ONLINE orders are paid. POS sales never read this.
 * Each order keeps the mode it was placed with, so switching here only
 * affects orders placed from now on.
 */
export default function PaymentSettingsPage() {
  const [s, setS] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch(`${API}/payment-settings`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setS)
      .catch(() => setMsg({ ok: false, text: "Could not load payment settings." }));
  }, []);

  async function save() {
    if (!s) return;
    setSaving(true); setMsg(null);
    try {
      const r = await fetch(`${API}/payment-settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: s.mode,
          advance_percent: Number(s.advance_percent),
          bkash_number: s.bkash_number,
          bkash_account_type: s.bkash_account_type,
          deadline_hours: Number(s.deadline_hours),
          reject_grace_hours: Number(s.reject_grace_hours),
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(Array.isArray(d?.message) ? d.message.join(", ") : d?.message || "Could not save.");
      setS(d);
      setMsg({ ok: true, text: "Saved. New online orders use this from now on." });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message ?? "Could not save." });
    } finally {
      setSaving(false);
    }
  }

  const example = s ? Math.ceil((2400 - 400) * (Number(s.advance_percent) || 0) / 100) : 0;

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-5">
        <header className="rounded-2xl bg-slate-950 px-6 py-5 text-white">
          <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-teal-400">Online Orders</p>
          <h1 className="mt-1 text-2xl font-semibold">Payment Settings</h1>
          <p className="mt-1 text-sm text-slate-400">
            How website orders are paid. POS / shop sales are not affected.
          </p>
        </header>

        {msg && (
          <div className={`rounded-2xl border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>
            {msg.text}
          </div>
        )}

        {!s ? (
          <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ["cod", "Cash on Delivery", "Customer pays everything on delivery. No advance. (Current system.)"],
                ["partial", "Partial payment", `Customer pays ${s.advance_percent}% by bKash before the order is approved, the rest on delivery.`],
              ] as const).map(([value, title, body]) => (
                <button key={value} type="button" onClick={() => setS({ ...s, mode: value })}
                  className={`rounded-2xl border-2 p-5 text-left transition ${s.mode === value ? "border-teal-500 bg-teal-50" : "border-slate-200 bg-white hover:border-slate-300"}`}>
                  <p className="text-sm font-bold text-slate-900">{s.mode === value ? "● " : "○ "}{title}</p>
                  <p className="mt-1 text-xs text-slate-600">{body}</p>
                </button>
              ))}
            </div>

            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-bold text-slate-900">bKash</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  <span className={lbl}>bKash number</span>
                  <input className={input} value={s.bkash_number} onChange={(e) => setS({ ...s, bkash_number: e.target.value })} placeholder="01XXXXXXXXX" inputMode="tel" />
                </label>
                <label>
                  <span className={lbl}>Account type</span>
                  <select className={input} value={s.bkash_account_type} onChange={(e) => setS({ ...s, bkash_account_type: e.target.value })}>
                    <option value="Personal">Personal — customer uses Send Money</option>
                    <option value="Merchant">Merchant — customer uses Payment</option>
                    <option value="Agent">Agent — customer uses Cash Out</option>
                  </select>
                </label>
                <label>
                  <span className={lbl}>Advance (%)</span>
                  <input className={input} type="number" min={1} max={100} value={s.advance_percent} onChange={(e) => setS({ ...s, advance_percent: e.target.value as any })} />
                </label>
                <label>
                  <span className={lbl}>Payment deadline (hours)</span>
                  <input className={input} type="number" min={1} value={s.deadline_hours} onChange={(e) => setS({ ...s, deadline_hours: e.target.value as any })} />
                </label>
                <label>
                  <span className={lbl}>Extra time after a rejection (hours)</span>
                  <input className={input} type="number" min={0} value={s.reject_grace_hours} onChange={(e) => setS({ ...s, reject_grace_hours: e.target.value as any })} />
                </label>
              </div>
              <div className="rounded-xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
                <p><b>How the advance is worked out:</b> {s.advance_percent}% of the product price after discount (regular price when there is no discount). The delivery charge is paid with the rest on delivery. Rounded up to whole taka.</p>
                <p className="mt-1">Example: products ৳2,400 − discount ৳400 = ৳2,000 → advance <b>৳{example.toLocaleString()}</b>.</p>
                <p className="mt-1">If it is not paid within {s.deadline_hours} hours the order is cancelled automatically and its stock released. An order whose payment is being verified is never cancelled.</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={save} disabled={saving}
                className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-50">
                {saving ? "Saving…" : "Save settings"}
              </button>
              <Link href="/payments/verification" className="text-sm font-semibold text-teal-700 hover:underline">Payment Verification →</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
