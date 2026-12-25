"use client";

import Link from "next/link";
import { useState } from "react";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { type EmployeeLite, EmployeePicker } from "@/components/expenses/pickers";
import { Card, Check, Empty, ErrorBox, Field, Group, Modal, NumInput, Page, Pill, SaveNotice, Skeleton, Stat, Table, btn, danger, field, headBtn, headPrimary, mini, primary, small, td, tdn } from "@/components/expenses/ui";
import { api, dayText, newKey, num, query, thisMonth, tk, today, useLoad, useSave } from "@/lib/expenses";

export default function OvertimePage() {
  return <WithSetup title="Overtime Management" need="payroll">{(kit) => <Overtime {...kit} />}</WithSetup>;
}

function Overtime({ setup, can }: Kit) {
  const [month, setMonth] = useState(thisMonth());
  const [state, setState] = useState("");
  const { data: d, error, reload } = useLoad<any>(`/payroll/overtime${query({ month, approval: state === "void" ? "" : state, status: state === "void" ? "void" : "" })}`);
  const [add, setAdd] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [gone, setGone] = useState<any>(null);
  const save = useSave();
  const pending = (d?.rows ?? []).filter((o: any) => o.approval === "pending" && o.status === "active");
  const decide = (ids: string[], what: "approve" | "reject") => save.run(async () => { await api(`/payroll/overtime/${what}`, "POST", { ids }); setPicked([]); await reload(); });
  return (
    <Page wide title="Overtime Management" sub={`Rate per hour = monthly salary ÷ (${setup.settings.ot_days} days × ${setup.settings.ot_hours} hours), times ${setup.settings.ot_multiplier}. Approved hours are added to that month's salary.`}
      actions={<><Link className={headBtn} href="/expenses/reports?type=overtime">Report</Link><button type="button" className={headPrimary} onClick={() => setAdd(true)}>+ Add overtime</button></>}>
      <div className="flex flex-wrap items-center gap-2"><input type="month" aria-label="Month" className={small} value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} /><select className={small} aria-label="Show" value={state} onChange={(e) => setState(e.target.value)}><option value="">All</option><option value="pending">Waiting</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="void">Cancelled</option></select></div>
      {error && <ErrorBox>{error}</ErrorBox>}
      <SaveNotice save={save} />
      {d && <div className="grid grid-cols-3 gap-3"><Stat label="Approved hours" value={num(d.totals.hours)} /><Stat label="Approved overtime" value={tk(d.totals.amount)} /><Stat label="Waiting for approval" tone={d.totals.pending ? "warn" : "plain"} value={d.totals.pending} /></div>}
      <Card flush title="Entries" right={can("approve") && pending.length > 0 && <div className="flex gap-2"><button type="button" className={mini} onClick={() => setPicked(picked.length === pending.length ? [] : pending.map((o: any) => o.id))}>{picked.length === pending.length ? "Clear" : "Select all waiting"}</button><button type="button" className={`${mini} border-emerald-300 bg-emerald-50 text-emerald-800`} disabled={!picked.length || save.busy} onClick={() => decide(picked, "approve")}>Approve {picked.length || ""}</button><button type="button" className={mini} disabled={!picked.length || save.busy} onClick={() => decide(picked, "reject")}>Reject</button></div>}>
        {!d && !error && <div className="p-5"><Skeleton /></div>}
        {d && (
          <Table heads={["", "Date", "Employee", { label: "Hours", right: true }, { label: "Monthly salary", right: true }, { label: "Rate / hour", right: true }, { label: "×", right: true }, { label: "Amount", right: true }, "Approval", "Payment", "Note", ""]} empty={d.rows.length === 0 ? <Empty>No overtime in this month.</Empty> : undefined}>
            {d.rows.map((o: any) => (
              <tr key={o.id} className={o.status === "void" ? "text-slate-400 line-through" : ""}>
                <td className={td}>{o.approval === "pending" && o.status === "active" && can("approve") && <input type="checkbox" aria-label={`Select ${o.employee.name}`} className="h-4 w-4 accent-teal-700" checked={picked.includes(o.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, o.id] : picked.filter((x) => x !== o.id))} />}</td>
                <td className={`${td} whitespace-nowrap text-xs`}>{dayText(o.date)}</td><td className={td}><Link href={`/expenses/employees/${o.employee.id}`} className="font-semibold hover:underline">{o.employee.name}</Link></td><td className={tdn}>{num(o.hours)}</td><td className={tdn}>{tk(o.monthly_salary)}</td><td className={tdn}>{tk(o.hourly_rate)}</td><td className={tdn}>{o.multiplier}</td><td className={`${tdn} font-semibold`}>{tk(o.amount)}</td>
                <td className={td}>{o.status === "void" ? "Cancelled" : o.approval === "approved" ? <Pill tone="green">Approved</Pill> : o.approval === "rejected" ? <Pill tone="red">Rejected</Pill> : <Pill tone="blue">Waiting</Pill>}</td>
                <td className={`${td} text-xs`}>{o.approval !== "approved" || o.status === "void" ? "—" : o.pay_status === "paid" ? <Pill tone="green">Paid</Pill> : o.pay_status === "partial" ? <Pill tone="amber">Partial</Pill> : <Pill tone="red">With the salary</Pill>}</td>
                <td className={`${td} text-xs`}>{o.void_reason ?? o.note ?? ""}</td>
                <td className={`${td} text-right`}>{o.status === "active" && (o.approval !== "approved" || can("approve")) && <button type="button" className={mini} onClick={() => setGone({ ...o, reason: "" })}>Cancel</button>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {add && <AddModal setup={setup} canApprove={can("approve")} onClose={() => setAdd(false)} onDone={() => { setAdd(false); void reload(); }} />}
      {gone && (
        <Modal title="Cancel overtime" sub={`${gone.employee.name}, ${dayText(gone.date)}, ${tk(gone.amount)}`} onClose={() => setGone(null)}>
          <Field label="Reason" required><input className={field} autoFocus value={gone.reason} onChange={(e) => setGone({ ...gone, reason: e.target.value })} /></Field>
          {gone.approval === "approved" && <p className="text-sm text-slate-600">It is taken out of the salary of that month.</p>}
          <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={() => setGone(null)}>Keep it</button><button type="button" className={danger} disabled={!gone.reason.trim() || save.busy} onClick={() => save.run(async () => { await api(`/payroll/overtime/${gone.id}/cancel`, "POST", { reason: gone.reason }); setGone(null); await reload(); })}>Cancel overtime</button></div>
        </Modal>
      )}
    </Page>
  );
}

type Row = { key: string; emp: (EmployeeLite & { ot_rate?: number | null }) | null; hours: string; note: string };
function AddModal({ setup, canApprove, onClose, onDone }: { setup: Kit["setup"]; canApprove: boolean; onClose: () => void; onDone: () => void }) {
  const r = setup.settings;
  const [date, setDate] = useState(today());
  const [times, setTimes] = useState(String(r.ot_multiplier));
  const [rows, setRows] = useState<Row[]>([{ key: newKey(), emp: null, hours: "", note: "" }]);
  const [approve, setApprove] = useState(canApprove);
  const [key] = useState(newKey);
  const save = useSave();
  const set = (k: string, p: Partial<Row>) => setRows((all) => all.map((x) => (x.key === k ? { ...x, ...p } : x)));
  const rate = (x: Row) => x.emp?.ot_rate ?? (x.emp?.monthly_salary ?? 0) / (r.ot_days * r.ot_hours);
  const amount = (x: Row) => Math.round((rate(x) * (Number(x.hours) || 0) * (Number(times) || 0) + Number.EPSILON) * 100) / 100;
  const ready = rows.filter((x) => x.emp && Number(x.hours) > 0);
  return (
    <Modal title="Add overtime" sub="One day, one or more employees. Or put the whole month's hours on its last day." onClose={onClose} width="max-w-3xl">
      <div className="grid gap-4 sm:grid-cols-3"><Field label="Date" required><input type="date" className={field} value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Field><Field label="Multiplier" hint="1 = normal rate, 1.5 = one and a half"><NumInput value={times} onChange={setTimes} /></Field></div>
      <div className="space-y-2">
        {rows.map((x) => (
          <div key={x.key} className="grid items-end gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[1fr_100px_1fr_110px_auto]">
            <Group label="Employee"><EmployeePicker ot value={x.emp} onPick={(e) => set(x.key, { emp: e as Row["emp"] })} /></Group>
            <Field label="Hours"><NumInput value={x.hours} onChange={(v) => set(x.key, { hours: v })} placeholder="0" /></Field>
            <Field label="Note"><input className={field} value={x.note} onChange={(e) => set(x.key, { note: e.target.value })} /></Field>
            <p className="pb-2 text-right text-sm font-bold tabular-nums">{tk(amount(x))}{x.emp && <span className="block text-[11px] font-normal text-slate-500">{tk(rate(x))} / h</span>}</p>
            <button type="button" aria-label="Remove" className="pb-3 text-slate-400 hover:text-rose-700" onClick={() => setRows(rows.length > 1 ? rows.filter((y) => y.key !== x.key) : rows)}>✕</button>
          </div>
        ))}
        <button type="button" className={mini} onClick={() => setRows([...rows, { key: newKey(), emp: null, hours: "", note: "" }])}>+ Another employee</button>
      </div>
      {canApprove && <Check checked={approve} onChange={setApprove}>Approve now and add it to the salary</Check>}
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || !ready.length || !(Number(times) > 0)} onClick={() => save.run(async (ok) => { await api("/payroll/overtime", "POST", { date, multiplier: times, approve, client_key: key, confirm_duplicate: ok, rows: ready.map((x) => ({ employee_id: x.emp!.id, hours: x.hours, note: x.note })) }); onDone(); })}>{save.busy ? "Saving…" : `Save ${tk(ready.reduce((t, x) => t + amount(x), 0))}`}</button></div>
    </Modal>
  );
}
