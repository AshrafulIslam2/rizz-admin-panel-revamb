"use client";

import { useState } from "react";
import { type Setup, type Slip, newKey, tk, today, useSave } from "@/lib/expenses";
import { forMethod } from "./pay";
import { SlipInput } from "./pickers";
import { Check, Field, Modal, NumInput, SaveNotice, btn, field, primary, small } from "./ui";

export type RunRow = { id: string; name: string; sub?: string; due: number; amount: number };
type Draft = RunRow & { on: boolean; text: string; method: string; account: string; charge: string; reference: string };

/**
 * One payment run for many people: this week's salary, the rest of the month, or
 * the Eid bonus. Everyone is a separate payment, so ten bank transfers are ten charges.
 */
export function PayRun({ title, sub, rows, setup, week, onSend, onClose, extraLabel }: {
  title: string; sub?: string; rows: RunRow[]; setup: Setup; week?: number; extraLabel?: string; onClose: () => void;
  onSend: (x: { date: string; week_no: number | null; note: string; attachment_ids: string[]; client_key: string; confirm_duplicate: boolean; extra_as_advance: boolean; rows: { id: string; amount: string; method_code: string; account_id: string | null; charge: number; reference: string }[] }) => Promise<void>;
}) {
  const start = forMethod(setup, "cash");
  const [common, setCommon] = useState(start.method_code);
  const [list, setList] = useState<Draft[]>(rows.map((r) => ({ ...r, on: r.amount > 0, text: r.amount > 0 ? String(r.amount) : "", method: start.method_code, account: start.account_id, charge: start.charge, reference: "" })));
  const [date, setDate] = useState(today());
  const [weekNo, setWeekNo] = useState(week ? String(week) : "");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<Slip[]>([]);
  const [extra, setExtra] = useState(false);
  const [key] = useState(newKey);
  const save = useSave();
  const set = (id: string, p: Partial<Draft>) => setList((all) => all.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const method = (code: string) => { const m = forMethod(setup, code); return { method: code, account: m.account_id, charge: m.charge_on ? m.charge : "" }; };
  const on = list.filter((r) => r.on && Number(r.text) > 0);
  const paid = on.reduce((t, r) => t + Number(r.text), 0);
  const charge = on.reduce((t, r) => t + (Number(r.charge) || 0), 0);
  const over = on.filter((r) => Number(r.text) > r.due + 0.005);
  return (
    <Modal title={title} sub={sub} onClose={onClose} width="max-w-5xl">
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Payment date"><input type="date" className={field} value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Field>
        {week !== undefined && <Field label="Week of the month"><select className={field} value={weekNo} onChange={(e) => setWeekNo(e.target.value)}><option value="">Not a weekly payment</option>{[1, 2, 3, 4, 5, 6].map((w) => <option key={w} value={w}>Week {w}</option>)}</select></Field>}
        <Field label="Everyone by"><select className={field} value={common} onChange={(e) => { setCommon(e.target.value); setList((all) => all.map((r) => ({ ...r, ...method(e.target.value) }))); }}>{setup.methods.filter((m) => m.active).map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}</select></Field>
        <Field label="Note"><input className={field} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500"><tr>
            <th className="px-3 py-2 text-left"><input type="checkbox" aria-label="Everyone" className="h-4 w-4 accent-teal-700" checked={list.every((r) => r.on)} onChange={(e) => setList((all) => all.map((r) => ({ ...r, on: e.target.checked })))} /></th>
            {["Employee", "Due", "Amount", "Method", "Account", "Charge", "Transaction ID"].map((h) => <th key={h} className="px-3 py-2 text-left">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {list.map((r) => (
              <tr key={r.id} className={r.on ? "" : "opacity-45"}>
                <td className="px-3 py-2"><input type="checkbox" aria-label={r.name} className="h-4 w-4 accent-teal-700" checked={r.on} onChange={(e) => set(r.id, { on: e.target.checked })} /></td>
                <td className="px-3 py-2"><b>{r.name}</b>{r.sub && <span className="block text-xs text-slate-500">{r.sub}</span>}</td>
                <td className="whitespace-nowrap px-3 py-2 tabular-nums">{tk(r.due)}</td>
                <td className="px-3 py-2"><NumInput className={`${small} w-24 text-right ${Number(r.text) > r.due + 0.005 ? "border-amber-500" : ""}`} label={`Amount for ${r.name}`} value={r.text} onChange={(v) => set(r.id, { text: v, on: true })} placeholder="0" /></td>
                <td className="px-3 py-2"><select className={small} aria-label="Method" value={r.method} onChange={(e) => set(r.id, method(e.target.value))}>{setup.methods.filter((m) => m.active).map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}</select></td>
                <td className="px-3 py-2"><select className={small} aria-label="Account" value={r.account} onChange={(e) => set(r.id, { account: e.target.value })}><option value="">Not chosen</option>{setup.accounts.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></td>
                <td className="px-3 py-2"><NumInput className={`${small} w-16 text-right`} label="Charge" value={r.charge} onChange={(v) => set(r.id, { charge: v })} placeholder="0" /></td>
                <td className="px-3 py-2"><input className={`${small} w-32`} aria-label="Transaction ID" value={r.reference} onChange={(e) => set(r.id, { reference: e.target.value })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <SlipInput compact label="Payment slip" files={files} onChange={setFiles} />
        <p className="text-slate-600"><b>{on.length}</b> payment{on.length === 1 ? "" : "s"} · paid <b className="tabular-nums">{tk(paid)}</b> · charge <b className="tabular-nums">{tk(charge)}</b> · cash out <b className="tabular-nums">{tk(paid + charge)}</b></p>
      </div>
      {over.length > 0 && (extraLabel ? <Check checked={extra} onChange={setExtra}>{over.map((r) => r.name).join(", ")}: more than what is due. {extraLabel}</Check> : <p className="text-sm text-amber-800">{over.map((r) => r.name).join(", ")}: more than what is due.</p>)}
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button>
        <button type="button" className={primary} disabled={save.busy || on.length === 0 || (over.length > 0 && !extra)} onClick={() => save.run((ok) => onSend({ date, week_no: weekNo ? Number(weekNo) : null, note, attachment_ids: files.map((f) => f.id), client_key: key, confirm_duplicate: ok, extra_as_advance: extra, rows: on.map((r) => ({ id: r.id, amount: r.text, method_code: r.method, account_id: r.account || null, charge: Number(r.charge) || 0, reference: r.reference })) }))}>{save.busy ? "Saving…" : `Save ${on.length} payment${on.length === 1 ? "" : "s"}`}</button></div>
    </Modal>
  );
}
