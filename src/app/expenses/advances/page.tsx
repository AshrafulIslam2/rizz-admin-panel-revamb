"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { type PayDraft, PayRows, PaymentModal, blankPay, payBody, payTotals } from "@/components/expenses/pay";
import { type EmployeeLite, EmployeePicker, SlipInput } from "@/components/expenses/pickers";
import { Card, Check, Empty, ErrorBox, Field, Group, Modal, NumInput, Page, SaveNotice, Skeleton, Stat, Table, Thumb, btn, field, headBtn, headPrimary, mini, primary, small, td, tdn } from "@/components/expenses/ui";
import { type Slip, api, dayText, monthText, newKey, photoUrl, thisMonth, tk, today, useLoad, useSave } from "@/lib/expenses";

export default function AdvancesPage({ searchParams }: { searchParams: Promise<{ employee?: string }> }) {
  const { employee } = use(searchParams);
  return <WithSetup title="Employee Advance" need="payroll">{(kit) => <Advances {...kit} employee={employee} />}</WithSetup>;
}

function Advances({ setup, can, employee }: Kit & { employee?: string }) {
  const [open, setOpen] = useState(true);
  const { data: d, error, reload } = useLoad<any>(`/payroll/advances${open ? "?open=true" : ""}`);
  const [give, setGive] = useState(!!employee);
  const [adjust, setAdjust] = useState<any>(null);
  const [payment, setPayment] = useState<string | null>(null);
  return (
    <Page wide title="Employee Advance" sub="Giving an advance is cash going out. Taking it back from a salary is not a new expense and moves no cash."
      actions={<><Link className={headBtn} href="/expenses/reports?type=advance">Report</Link>{can("pay") && <button type="button" className={headPrimary} onClick={() => setGive(true)}>+ Give advance</button>}</>}>
      {error && <ErrorBox>{error}</ErrorBox>}
      {d && <div className="grid grid-cols-3 gap-3"><Stat label="Given" value={tk(d.totals.given)} /><Stat label="Taken back" value={tk(d.totals.adjusted)} /><Stat label="Remaining balance" tone={d.totals.left > 0 ? "warn" : "good"} value={tk(d.totals.left)} /></div>}
      <Card flush title="Advances" right={<Check checked={open} onChange={setOpen}>Only with a balance left</Check>}>
        {!d && !error && <div className="p-5"><Skeleton /></div>}
        {d && (
          <Table heads={["Employee", "Given on", "Reason", { label: "Advance", right: true }, "Taken back", { label: "Remaining", right: true }, "Monthly plan", ""]} empty={d.rows.length === 0 ? <Empty>{open ? "No advance is outstanding." : "No advance yet."}</Empty> : undefined}>
            {d.rows.map((a: any) => (
              <tr key={a.id} className="hover:bg-slate-50/70">
                <td className={td}><Link href={`/expenses/employees/${a.employee.id}`} className="flex items-center gap-2 font-semibold text-teal-800 hover:underline"><Thumb src={photoUrl(a.employee.photo_id)} size={32} />{a.employee.name}</Link></td>
                <td className={`${td} whitespace-nowrap text-xs`}>{dayText(a.date)}<button type="button" className="block font-mono font-semibold text-teal-800 hover:underline" onClick={() => setPayment(a.id)}>{a.payment_no}</button></td>
                <td className={`${td} text-xs`}>{a.opening ? "From before this system" : a.reason ?? (a.purpose === "salary" ? "Paid more than the salary due" : "—")}</td>
                <td className={`${tdn} font-semibold`}>{tk(a.given)}<span className="block text-xs font-normal text-slate-500">{a.opening ? "" : a.method_name}</span></td>
                <td className={`${td} text-xs`}>{a.adjustments.length === 0 ? "—" : a.adjustments.map((x: any) => <Link key={x.id} href={`/expenses/entry/${x.expense.id}`} className="block hover:underline">{monthText(x.expense.month, true)}: {tk(x.amount)}</Link>)}</td>
                <td className={`${tdn} ${a.left > 0 ? "font-bold text-amber-700" : "text-emerald-700"}`}>{a.left > 0 ? tk(a.left) : "Cleared"}</td>
                <td className={td}><Plan a={a} onSaved={reload} /></td>
                <td className={`${td} text-right`}>{a.left > 0 && <button type="button" className={mini} onClick={() => setAdjust(a)}>Take back</button>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {give && <GiveModal setup={setup} employeeId={employee} onClose={() => setGive(false)} onDone={() => { setGive(false); void reload(); }} />}
      {adjust && <TakeBackModal a={adjust} onClose={() => setAdjust(null)} onDone={() => { setAdjust(null); void reload(); }} />}
      {payment && <PaymentModal id={payment} setup={setup} can={can} onClose={() => setPayment(null)} onChanged={reload} />}
    </Page>
  );
}

function Plan({ a, onSaved }: { a: any; onSaved: () => void }) {
  const [text, setText] = useState(a.monthly_adjust ? String(a.monthly_adjust) : "");
  const save = useSave();
  if (a.left <= 0) return <span className="text-xs text-slate-400">—</span>;
  const changed = (Number(text) || 0) !== (a.monthly_adjust ?? 0);
  return <span className="flex items-center gap-1.5"><NumInput className={`${small} w-20 text-right`} label="Monthly adjustment" value={text} onChange={setText} placeholder="All" />{changed && <button type="button" className={mini} disabled={save.busy} onClick={() => save.run(async () => { await api(`/payroll/advances/${a.id}`, "PATCH", { monthly_adjust: text || 0 }); onSaved(); })}>Save</button>}{save.error && <span className="text-xs text-rose-700">{save.error}</span>}</span>;
}

function GiveModal({ setup, employeeId, onClose, onDone }: { setup: Kit["setup"]; employeeId?: string; onClose: () => void; onDone: () => void }) {
  const [emp, setEmp] = useState<EmployeeLite | null>(null);
  const [rows, setRows] = useState<PayDraft[]>([blankPay(setup)]);
  const [date, setDate] = useState(today());
  const [reason, setReason] = useState("");
  const [monthly, setMonthly] = useState("");
  const [files, setFiles] = useState<Slip[]>([]);
  const [key] = useState(newKey);
  const save = useSave();
  useEffect(() => { if (employeeId) api<EmployeeLite>(`/payroll/employees/${employeeId}`).then(setEmp).catch(() => {}); }, [employeeId]);
  const t = payTotals(rows);
  const months = Number(monthly) > 0 && t.paid > 0 ? Math.ceil(t.paid / Number(monthly)) : 0;
  return (
    <Modal title="Give an advance" onClose={onClose} width="max-w-3xl">
      <div className="grid gap-4 sm:grid-cols-2">
        <Group label="Employee" required><EmployeePicker value={emp} onPick={setEmp} /></Group>
        <Field label="Date" required><input type="date" className={field} value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Reason"><input className={field} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <Field label="Take back each month" hint={months ? `About ${months} month${months === 1 ? "" : "s"}. It is suggested on the salary sheet; you confirm it each month.` : "Empty = decide each month."}><NumInput value={monthly} onChange={setMonthly} placeholder="0" /></Field>
      </div>
      <PayRows rows={rows} onChange={setRows} setup={setup} />
      <SlipInput files={files} onChange={setFiles} label="Slip" />
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || !emp || t.paid <= 0} onClick={() => save.run(async (ok) => { await api("/payroll/advances", "POST", { employee_id: emp!.id, date, reason, monthly_adjust: monthly || 0, payments: payBody(rows), attachment_ids: files.map((f) => f.id), client_key: key, confirm_duplicate: ok }); onDone(); })}>{save.busy ? "Saving…" : `Give ${t.paid ? tk(t.paid) : "advance"}`}</button></div>
    </Modal>
  );
}

function TakeBackModal({ a, onClose, onDone }: { a: any; onClose: () => void; onDone: () => void }) {
  const [month, setMonth] = useState(thisMonth());
  const [amount, setAmount] = useState(String(Math.min(a.left, a.monthly_adjust ?? a.left)));
  const [date, setDate] = useState(today());
  const { data } = useLoad<any>(`/payroll/salary?month=${month}`);
  const row = data?.rows?.find((r: any) => r.employee.id === a.employee.id);
  const save = useSave();
  return (
    <Modal title={`Take back from ${a.employee.name}`} sub={`${tk(a.left)} is left of this advance`} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-3"><Field label="From the salary of"><input type="month" className={field} value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} /></Field><Field label="Amount"><NumInput value={amount} onChange={setAmount} /></Field><Field label="Date"><input type="date" className={field} value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Field></div>
      {data && <p className="text-sm text-slate-600">{row ? <>Due for {monthText(month)}: <b className="tabular-nums">{tk(row.due)}</b>{Number(amount) > 0 && row.due >= Number(amount) ? <>, after this <b className="tabular-nums">{tk(row.due - Number(amount))}</b></> : null}</> : `No salary in ${monthText(month)}.`}</p>}
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || !(Number(amount) > 0) || !row} onClick={() => save.run(async () => { await api("/payroll/advances/adjust", "POST", { month, date, employee_id: a.employee.id, payment_id: a.id, amount }); onDone(); })}>Adjust {Number(amount) > 0 ? tk(Number(amount)) : ""}</button></div>
    </Modal>
  );
}
