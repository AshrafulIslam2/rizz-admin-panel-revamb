"use client";

import Link from "next/link";
import { useState } from "react";
import { type EntryRow, type Payment, type Setup, type Slip, api, dayText, newKey, query, timeText, tk, today, useLoad, useSave } from "@/lib/expenses";
import { SlipGallery, SlipInput, type SupplierLite, SupplierPicker } from "./pickers";
import { Check, ErrorBox, Field, Group, HistoryList, Modal, NumInput, Pill, SaveNotice, Skeleton, Tabs, btn, danger, field, mini, primary, small } from "./ui";

// ── Payment rows: one per transfer ──────────────────────────────────────────

export type PayDraft = { key: string; method_code: string; account_id: string; amount: string; charge_on: boolean; charge: string; charge_note: string; reference: string; note: string; files: Slip[]; more: boolean };

const remembered = (code: string) => { try { return localStorage.getItem(`rizz-expense-account-${code}`) ?? ""; } catch { return ""; } };
const remember = (code: string, id: string) => { try { localStorage.setItem(`rizz-expense-account-${code}`, id); } catch { /* private window */ } };

/** The usual account and default charge of a payment method. */
export function forMethod(setup: Setup, code: string): Pick<PayDraft, "method_code" | "account_id" | "charge_on" | "charge"> {
  const m = setup.methods.find((x) => x.code === code);
  const fits = setup.accounts.filter((a) => a.active && a.method_code === code);
  const last = remembered(code);
  return { method_code: code, account_id: (fits.find((a) => a.id === last) ?? fits[0])?.id ?? "", charge_on: (m?.default_charge ?? 0) > 0, charge: m?.default_charge ? String(m.default_charge) : "" };
}
export const blankPay = (setup: Setup, amount = ""): PayDraft => ({ key: newKey(), amount, charge_note: "", reference: "", note: "", files: [], more: false, ...forMethod(setup, setup.methods.find((m) => m.active)?.code ?? "cash") });

const val = (s: string) => Number(s) || 0;
export const payTotals = (rows: PayDraft[]) => {
  const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  const paid = r2(rows.reduce((t, r) => t + val(r.amount), 0));
  const charge = r2(rows.reduce((t, r) => t + (val(r.amount) > 0 && r.charge_on ? val(r.charge) : 0), 0));
  return { paid, charge, outflow: r2(paid + charge) };
};
export const payBody = (rows: PayDraft[]) => rows.filter((r) => val(r.amount) > 0).map((r) => {
  remember(r.method_code, r.account_id);
  return { method_code: r.method_code, account_id: r.account_id || null, amount: val(r.amount), charge: r.charge_on ? val(r.charge) : 0, charge_note: r.charge_note, reference: r.reference, note: r.note, attachment_ids: r.files.map((f) => f.id) };
});

export function PayRows({ rows, onChange, setup, due }: { rows: PayDraft[]; onChange: (r: PayDraft[]) => void; setup: Setup; due?: number }) {
  const set = (key: string, patch: Partial<PayDraft>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const t = payTotals(rows);
  const left = due === undefined ? null : Math.round((due - t.paid + Number.EPSILON) * 100) / 100;
  return (
    <div className="space-y-3">
      {rows.map((r, i) => (
        <div key={r.key} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-12">
            <Field label="Method" className="md:col-span-3">
              <select className={field} value={r.method_code} onChange={(e) => set(r.key, forMethod(setup, e.target.value))}>{setup.methods.filter((m) => m.active || m.code === r.method_code).map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}</select>
            </Field>
            <Field label="From account" className="md:col-span-3">
              <select className={field} value={r.account_id} onChange={(e) => set(r.key, { account_id: e.target.value })}><option value="">Not chosen</option>{setup.accounts.filter((a) => a.active || a.id === r.account_id).map((a) => <option key={a.id} value={a.id}>{a.name}{a.number ? ` · ${a.number}` : ""}</option>)}</select>
            </Field>
            <Field label="Amount paid" className="md:col-span-3">
              <span className="flex gap-1.5">
                <NumInput value={r.amount} onChange={(v) => set(r.key, { amount: v })} placeholder="0" />
                {left !== null && left > 0 && !val(r.amount) && <button type="button" className={mini} onClick={() => set(r.key, { amount: String(left) })}>All</button>}
              </span>
            </Field>
            <Group label="Extra charge" className="md:col-span-3">
              <span className="flex items-center gap-2">
                <button type="button" aria-pressed={r.charge_on} onClick={() => set(r.key, { charge_on: !r.charge_on })} className={`rounded-lg border px-2.5 py-2 text-xs font-semibold ${r.charge_on ? "border-amber-400 bg-amber-50 text-amber-900" : "border-slate-200 bg-white text-slate-500"}`}>{r.charge_on ? "Yes" : "No"}</button>
                <NumInput value={r.charge_on ? r.charge : ""} disabled={!r.charge_on} onChange={(v) => set(r.key, { charge: v })} placeholder="0" label="Extra charge amount" />
              </span>
            </Group>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {r.more || r.reference || r.note || r.charge_note ? (
              <>
                <input className={`${small} min-w-[150px] flex-1`} value={r.reference} placeholder="Transaction ID / reference" aria-label="Transaction ID" onChange={(e) => set(r.key, { reference: e.target.value })} />
                {r.charge_on && <input className={`${small} min-w-[150px] flex-1`} value={r.charge_note} placeholder="What the charge is for" aria-label="Charge note" onChange={(e) => set(r.key, { charge_note: e.target.value })} />}
                <input className={`${small} min-w-[150px] flex-1`} value={r.note} placeholder="Note" aria-label="Payment note" onChange={(e) => set(r.key, { note: e.target.value })} />
              </>
            ) : <button type="button" className={mini} onClick={() => set(r.key, { more: true })}>+ Transaction ID / note</button>}
            <SlipInput compact label="Payment slip" files={r.files} onChange={(files) => set(r.key, { files })} />
            {rows.length > 1 && <button type="button" onClick={() => onChange(rows.filter((x) => x.key !== r.key))} className="ml-auto text-xs font-semibold text-rose-700 hover:underline">Remove payment {i + 1}</button>}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className={mini} onClick={() => onChange([...rows, { ...blankPay(setup), ...forMethod(setup, setup.methods.find((m) => m.active && !rows.some((r) => r.method_code === m.code))?.code ?? "cash") }])}>+ Pay part by another method</button>
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <div><dt className="inline text-slate-500">Paid </dt><dd className="inline font-semibold tabular-nums">{tk(t.paid)}</dd></div>
          <div><dt className="inline text-slate-500">Charge </dt><dd className="inline font-semibold tabular-nums">{tk(t.charge)}</dd></div>
          <div><dt className="inline text-slate-500">Total cash out </dt><dd className="inline font-semibold tabular-nums">{tk(t.outflow)}</dd></div>
          {left !== null && <div><dt className="inline text-slate-500">Remaining due </dt><dd className={`inline font-bold tabular-nums ${left > 0 ? "text-rose-700" : left < 0 ? "text-amber-700" : "text-emerald-700"}`}>{tk(left)}</dd></div>}
        </dl>
      </div>
    </div>
  );
}

// ── Pay one entry ───────────────────────────────────────────────────────────

export function PayEntryModal({ entry, setup, onClose, onDone }: { entry: Pick<EntryRow, "id" | "expense_no" | "name" | "party_name" | "total" | "settled" | "due">; setup: Setup; onClose: () => void; onDone: () => void }) {
  const [rows, setRows] = useState<PayDraft[]>([blankPay(setup)]);
  const [date, setDate] = useState(today());
  const [key] = useState(newKey);
  const save = useSave();
  const t = payTotals(rows);
  const submit = () => save.run(async (ok) => { await api(`/entries/${entry.id}/pay`, "POST", { date, payments: payBody(rows), client_key: key, confirm_duplicate: ok }); onDone(); });
  return (
    <Modal title={`Record payment — ${entry.expense_no}`} sub={`${entry.name}${entry.party_name ? ` · ${entry.party_name}` : ""}`} onClose={onClose} width="max-w-3xl">
      <div className="flex flex-wrap gap-6 text-sm">
        <p><span className="block text-xs text-slate-500">Payable</span><b className="tabular-nums">{tk(entry.total)}</b></p>
        <p><span className="block text-xs text-slate-500">Paid before</span><b className="tabular-nums">{tk(entry.settled)}</b></p>
        <p><span className="block text-xs text-slate-500">Due</span><b className="tabular-nums text-rose-700">{tk(entry.due)}</b></p>
        <Field label="Payment date" className="ml-auto w-44"><input type="date" className={field} value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
      <PayRows rows={rows} onChange={setRows} setup={setup} due={entry.due} />
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || t.paid <= 0} onClick={submit}>{save.busy ? "Saving…" : `Save payment ${t.paid ? tk(t.paid) : ""}`}</button></div>
    </Modal>
  );
}

// ── Pay a supplier ──────────────────────────────────────────────────────────

export function SupplierPayModal({ supplier: fixed, setup, onClose, onDone, advance }: { supplier: SupplierLite | null; setup: Setup; onClose: () => void; onDone: () => void; advance?: boolean }) {
  const [supplier, setSupplier] = useState<SupplierLite | null>(fixed);
  const { data } = useLoad<any>(supplier ? `/suppliers/${supplier.id}` : null);
  const [mode, setMode] = useState<"oldest" | "pick" | "advance">(advance ? "advance" : "oldest");
  const [rows, setRows] = useState<PayDraft[]>([blankPay(setup)]);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [extra, setExtra] = useState(false);
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [key] = useState(newKey);
  const save = useSave();
  const open = ((data?.entries ?? []) as EntryRow[]).filter((e) => e.status === "active" && e.approval === "approved" && e.due > 0).reverse();
  const due = data?.totals?.due ?? 0;
  const t = payTotals(rows);
  const chosen = Object.values(picked).reduce((s, v) => s + (Number(v) || 0), 0);
  const target = mode === "pick" ? chosen : due;
  const over = mode !== "advance" && t.paid > target + 0.005;
  const submit = () => supplier && save.run(async (ok) => {
    await api(`/suppliers/${supplier.id}/pay`, "POST", {
      date, note, payments: payBody(rows), client_key: key, confirm_duplicate: ok, advance_only: mode === "advance", extra_as_advance: extra,
      allocations: mode === "pick" ? Object.entries(picked).filter(([, v]) => Number(v) > 0).map(([expense_id, v]) => ({ expense_id, amount: Number(v) })) : undefined,
    });
    onDone();
  });
  return (
    <Modal title={mode === "advance" ? "Advance to supplier" : "Pay supplier"} onClose={onClose} width="max-w-3xl">
      <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
        <Group label="Supplier" required>{fixed ? <p className={`${field} bg-slate-50 font-semibold`}>{fixed.name}</p> : <SupplierPicker setup={setup} value={supplier} onPick={(s) => { setSupplier(s); setPicked({}); }} canAdd={false} />}</Group>
        <Field label="Payment date"><input type="date" className={field} value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
      {supplier && data && (
        <p className="text-sm">Due <b className="tabular-nums text-rose-700">{tk(due)}</b> on {open.length} entr{open.length === 1 ? "y" : "ies"}{data.totals.advance > 0 && <> · advance held <b className="tabular-nums text-teal-700">{tk(data.totals.advance)}</b></>}</p>
      )}
      <Tabs value={mode} onChange={setMode} items={[{ key: "oldest", label: "Oldest due first" }, { key: "pick", label: "Choose purchases" }, { key: "advance", label: "Advance (no purchase yet)" }]} />
      {mode === "pick" && supplier && (
        <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200">
          {open.length === 0 && <p className="px-4 py-3 text-sm text-slate-500">Nothing is due.</p>}
          {open.map((e) => (
            <div key={e.id} className="flex items-center gap-3 border-b border-slate-100 px-4 py-2 text-sm last:border-0">
              <span className="min-w-0 flex-1"><b className="font-mono text-xs">{e.expense_no}</b> {e.name}<span className="block text-[11px] text-slate-500">{dayText(e.date)}{e.bill_no ? ` · bill ${e.bill_no}` : ""} · due {tk(e.due)}</span></span>
              <NumInput className={`${small} w-28 text-right`} label={`Amount for ${e.expense_no}`} value={picked[e.id] ?? ""} placeholder="0" onChange={(v) => setPicked({ ...picked, [e.id]: v })} />
              <button type="button" className={mini} onClick={() => setPicked({ ...picked, [e.id]: String(e.due) })}>Full</button>
            </div>
          ))}
        </div>
      )}
      <PayRows rows={rows} onChange={setRows} setup={setup} due={mode === "advance" ? undefined : target} />
      {over && <Check checked={extra} onChange={setExtra}>Keep the extra {tk(t.paid - target)} as advance with this supplier</Check>}
      <Field label="Note"><input className={field} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || !supplier || t.paid <= 0 || (over && !extra)} onClick={submit}>{save.busy ? "Saving…" : `Save ${mode === "advance" ? "advance" : "payment"} ${t.paid ? tk(t.paid) : ""}`}</button></div>
    </Modal>
  );
}

/** Uses money paid in advance to settle a purchase. No cash moves. */
export function UseAdvanceModal({ supplier, entries, advance, onClose, onDone }: { supplier: { id: string; name: string }; entries: EntryRow[]; advance: number; onClose: () => void; onDone: () => void }) {
  const open = entries.filter((e) => e.status === "active" && e.approval === "approved" && e.due > 0).reverse();
  const [id, setId] = useState(open[0]?.id ?? "");
  const e = open.find((x) => x.id === id);
  const [amount, setAmount] = useState(open[0] ? String(Math.min(open[0].due, advance)) : "");
  const [date, setDate] = useState(today());
  const save = useSave();
  return (
    <Modal title="Use advance" sub={`${supplier.name} holds ${tk(advance)} of your money. Adjusting it is not a new payment.`} onClose={onClose}>
      {open.length === 0 ? <p className="text-sm text-slate-500">Nothing is due to this supplier.</p> : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Against" className="sm:col-span-2"><select className={field} value={id} onChange={(ev) => { setId(ev.target.value); const x = open.find((o) => o.id === ev.target.value); if (x) setAmount(String(Math.min(x.due, advance))); }}>{open.map((x) => <option key={x.id} value={x.id}>{x.expense_no} — {x.name} (due {tk(x.due)})</option>)}</select></Field>
          <Field label="Amount"><NumInput value={amount} onChange={setAmount} /></Field>
          <Field label="Date"><input type="date" className={field} value={date} max={today()} onChange={(ev) => setDate(ev.target.value)} /></Field>
        </div>
      )}
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || !e || !(Number(amount) > 0)} onClick={() => save.run(async () => { await api(`/suppliers/${supplier.id}/use-advance`, "POST", { expense_id: id, amount: Number(amount), date }); onDone(); })}>Adjust {Number(amount) > 0 ? tk(Number(amount)) : ""}</button></div>
    </Modal>
  );
}

// ── Cancel an entry ─────────────────────────────────────────────────────────

export function CancelModal({ entry, onClose, onDone }: { entry: Pick<EntryRow, "id" | "expense_no" | "name" | "total" | "settled" | "supplier_id" | "employee_id" | "party_name">; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const keepable = !!(entry.supplier_id || entry.employee_id);
  const [money, setMoney] = useState<"keep" | "void" | "">(entry.settled > 0 && !keepable ? "void" : "");
  const save = useSave();
  return (
    <Modal title={`Cancel ${entry.expense_no}`} sub={`${entry.name} · ${tk(entry.total)}`} onClose={onClose}>
      <p className="text-sm text-slate-600">It leaves every total but stays on record, marked cancelled, with your name and the reason.</p>
      <Field label="Reason" required><input className={field} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. entered twice" /></Field>
      {entry.settled > 0 && (
        <fieldset className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
          <legend className="px-1 text-xs font-semibold text-amber-900">{tk(entry.settled)} is already paid on it. What happens to that money?</legend>
          {keepable && <label className="flex gap-2"><input type="radio" name="money" checked={money === "keep"} onChange={() => setMoney("keep")} /><span><b>{entry.party_name} still has it</b> — keep it as an advance for later</span></label>}
          <label className="flex gap-2"><input type="radio" name="money" checked={money === "void"} onChange={() => setMoney("void")} /><span><b>It was never paid, or it came back</b> — cancel the payment too</span></label>
        </fieldset>
      )}
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Keep the entry</button><button type="button" className={danger} disabled={save.busy || !reason.trim() || (entry.settled > 0 && !money)} onClick={() => save.run(async () => { await api(`/entries/${entry.id}/cancel`, "POST", { reason, payments: money || undefined }); onDone(); })}>{save.busy ? "Cancelling…" : "Cancel this entry"}</button></div>
    </Modal>
  );
}

// ── One payment ─────────────────────────────────────────────────────────────

export function PaymentModal({ id, setup, can, onClose, onChanged }: { id: string; setup: Setup; can: (p: any) => boolean; onClose: () => void; onChanged: () => void }) {
  const { data: p, error, reload } = useLoad<any>(`/payments/${id}`);
  const [edit, setEdit] = useState<null | { method_code: string; account_id: string; date: string; charge: string; charge_note: string; reference: string; note: string }>(null);
  const [cancel, setCancel] = useState<string | null>(null);
  const save = useSave();
  const changed = () => { setEdit(null); setCancel(null); void reload(); onChanged(); };
  const live = p?.status === "active";
  return (
    <Modal title={p ? `Payment ${p.payment_no}` : "Payment"} sub={p ? `${dayText(p.date)} · ${p.party_name ?? ""}` : undefined} onClose={onClose} width="max-w-2xl">
      {error && <ErrorBox>{error}</ErrorBox>}
      {!p && !error && <Skeleton rows={4} />}
      {p && (
        <>
          {!live && <p className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm text-slate-600">Cancelled by {p.voided_by}: {p.void_reason}</p>}
          {edit ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Date"><input type="date" className={field} max={today()} value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></Field>
              <Field label="Method"><select className={field} value={edit.method_code} onChange={(e) => setEdit({ ...edit, method_code: e.target.value, account_id: forMethod(setup, e.target.value).account_id })}>{setup.methods.filter((m) => m.active || m.code === edit.method_code).map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}</select></Field>
              <Field label="Account"><select className={field} value={edit.account_id} onChange={(e) => setEdit({ ...edit, account_id: e.target.value })}><option value="">Not chosen</option>{setup.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
              <Field label="Extra charge"><NumInput value={edit.charge} onChange={(v) => setEdit({ ...edit, charge: v })} placeholder="0" /></Field>
              <Field label="Transaction ID"><input className={field} value={edit.reference} onChange={(e) => setEdit({ ...edit, reference: e.target.value })} /></Field>
              <Field label="Charge note"><input className={field} value={edit.charge_note} onChange={(e) => setEdit({ ...edit, charge_note: e.target.value })} /></Field>
              <Field label="Note" className="sm:col-span-2"><input className={field} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></Field>
              <p className="text-xs text-slate-500 sm:col-span-2">The amount cannot be changed. If it is wrong, cancel this payment and enter it again.</p>
              <div className="flex gap-2 sm:col-span-2"><button type="button" className={primary} disabled={save.busy} onClick={() => save.run(async () => { await api(`/payments/${id}`, "PATCH", { ...edit, account_id: edit.account_id || null, charge: Number(edit.charge) || 0 }); changed(); })}>Save</button><button type="button" className={btn} onClick={() => setEdit(null)}>Back</button></div>
            </div>
          ) : (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
              {([["Amount paid", tk(p.amount)], ["Extra charge", p.charge ? `${tk(p.charge)}${p.charge_name ? ` (${p.charge_name})` : ""}` : "None"], ["Total cash out", tk(p.outflow)], ["Method", p.method_name], ["Account", p.account_name ?? "Not chosen"], ["Transaction ID", p.reference ?? "—"], ["Entered by", p.created_by], ["Entered at", timeText(p.created_at)], ["Note", [p.reason, p.charge_note, p.note].filter(Boolean).join(" · ") || "—"]] as [string, string][]).map(([k, v]) => <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="font-semibold text-slate-900">{v}</dd></div>)}
            </dl>
          )}
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-600">What it paid</p>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
              {p.settlements.map((s: any) => <li key={s.id} className={`flex items-center justify-between gap-3 px-4 py-2 ${s.voided_at ? "text-slate-400 line-through" : ""}`}><Link href={`/expenses/entry/${s.expense.id}`} className="hover:underline"><b className="font-mono text-xs">{s.expense.expense_no}</b> {s.expense.name}{s.kind === "advance" ? ` (adjusted ${dayText(s.date)})` : ""}</Link><span className="tabular-nums">{tk(s.amount)}</span></li>)}
              {p.left > 0 && <li className="flex justify-between px-4 py-2 text-teal-800"><span>Advance still held</span><b className="tabular-nums">{tk(p.left)}</b></li>}
            </ul>
          </div>
          <Group label="Slips"><SlipGallery files={p.attachments} entity="payment" entityId={p.id} canEdit={live && can("pay")} onChange={changed} /></Group>
          <details className="rounded-xl border border-slate-200 px-4 py-3"><summary className="cursor-pointer text-sm font-semibold text-slate-700">History</summary><div className="mt-3"><HistoryList rows={p.history} /></div></details>
          <SaveNotice save={save} />
          {cancel !== null && (
            <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
              <Field label="Why is this payment cancelled?" required><input className={field} autoFocus value={cancel} onChange={(e) => setCancel(e.target.value)} placeholder="e.g. entered by mistake, money returned" /></Field>
              <p className="text-xs text-rose-800">{p.settlements.some((s: any) => !s.voided_at) ? "What it paid becomes due again. " : ""}The payment stays on record, marked cancelled.</p>
              <div className="flex gap-2"><button type="button" className={danger} disabled={save.busy || !cancel.trim()} onClick={() => save.run(async () => { await api(`/payments/${id}/cancel`, "POST", { reason: cancel }); changed(); })}>Cancel this payment</button><button type="button" className={btn} onClick={() => setCancel(null)}>Keep it</button></div>
            </div>
          )}
          {live && !edit && cancel === null && !p.opening && (
            <div className="flex justify-end gap-2">
              {can("approve") && <button type="button" className={danger} onClick={() => setCancel("")}>Cancel payment</button>}
              {can("pay") && <button type="button" className={btn} onClick={() => setEdit({ method_code: p.method_code, account_id: p.account_id ?? "", date: p.date, charge: String(p.charge || ""), charge_note: p.charge_note ?? "", reference: p.reference ?? "", note: p.note ?? "" })}>Edit details</button>}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}

export const PaymentState = ({ p }: { p: Pick<Payment, "status" | "approval" | "void_reason"> }) => (p.status === "void" ? <Pill tone="gray" title={p.void_reason ?? undefined}>Cancelled</Pill> : p.approval === "pending" ? <Pill tone="blue">Needs approval</Pill> : null);
export { query };
