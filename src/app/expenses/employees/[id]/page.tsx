"use client";

import Link from "next/link";
import { use, useState } from "react";
import { EmployeeForm, LeaveForm, SalaryForm } from "@/components/expenses/employee-form";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { PaymentModal, PaymentState } from "@/components/expenses/pay";
import { SlipGallery } from "@/components/expenses/pickers";
import { Card, Empty, ErrorBox, HistoryList, Page, Pill, PlaceTag, SaveNotice, Skeleton, Stat, StatusPill, Table, Tabs, Thumb, headBtn, headPrimary, mini, td, tdn } from "@/components/expenses/ui";
import { type Payment, api, dayText, monthText, num, photoUrl, tk, useLoad, useSave } from "@/lib/expenses";

export default function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <WithSetup title="Employee" need="payroll">{(kit) => <Profile id={id} {...kit} />}</WithSetup>;
}

function Profile({ id, setup, can }: Kit & { id: string }) {
  const { data: e, setData, error, reload } = useLoad<any>(`/payroll/employees/${id}`);
  const [tab, setTab] = useState<"salary" | "payments" | "advance" | "overtime" | "bonus" | "about">("salary");
  const [form, setForm] = useState<null | "edit" | "salary" | "leave">(null);
  const [payment, setPayment] = useState<string | null>(null);
  const save = useSave();
  const back = { href: "/expenses/employees", label: "Employee Management" };
  if (error) return <Page title="Employee" back={back}><ErrorBox>{error}</ErrorBox></Page>;
  if (!e) return <Page title="Employee" back={back}><Skeleton rows={7} /></Page>;
  const saved = (next: any) => { setForm(null); setData(next); };
  const advances = (e.payments as Payment[]).filter((p) => p.purpose === "advance" || (p.left ?? 0) > 0);
  const link = (x: any) => <Link className="whitespace-nowrap font-mono text-xs font-semibold text-teal-800 hover:underline" href={`/expenses/entry/${x.id}`}>{x.expense_no}</Link>;
  const payLink = (p: Payment) => <button type="button" className="font-mono text-xs font-semibold text-teal-800 hover:underline" onClick={() => setPayment(p.id)}>{p.payment_no}</button>;
  return (
    <Page title={<span className="flex items-center gap-4"><Thumb src={photoUrl(e.photo_id)} alt={e.name} size={56} /><span>{e.name}{e.status !== "active" && <span className="ml-3 align-middle"><Pill>Left {dayText(e.resigned_on)}</Pill></span>}</span></span>}
      sub={[e.emp_no, e.designation, e.department, e.location_name, e.phone].filter(Boolean).join(" · ")} back={back}
      actions={<>
        {can("pay") && e.status === "active" && <Link href={`/expenses/advances?employee=${e.id}`} className={headBtn}>Give advance</Link>}
        <button type="button" className={headPrimary} onClick={() => setForm("salary")}>Change salary</button>
        <button type="button" className={headBtn} onClick={() => setForm("edit")}>Edit profile</button>
        {e.status === "active" ? <button type="button" className={headBtn} onClick={() => setForm("leave")}>Left the job</button>
          : <button type="button" className={headBtn} disabled={save.busy} onClick={() => save.run(async () => { setData(await api(`/payroll/employees/${id}/status`, "POST", { status: "active" })); })}>Working again</button>}
      </>}>
      <SaveNotice save={save} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5"><Stat label="Monthly salary" value={tk(e.monthly_salary)} sub={e.salary_type === "weekly" ? `${tk(e.weekly_amount)} every week` : "Paid once a month"} /><Stat label="Earned so far" value={tk(e.totals.earned)} /><Stat label="Paid so far" value={tk(e.totals.paid)} sub="Advances included" /><Stat label="Due" tone={e.totals.due > 0 ? "bad" : "good"} value={tk(e.totals.due)} /><Stat label="Advance balance" tone={e.totals.advance > 0 ? "warn" : "plain"} value={tk(e.totals.advance)} /></div>
      <Tabs value={tab} onChange={setTab} items={[{ key: "salary", label: "Salary months" }, { key: "payments", label: "Payments" }, { key: "advance", label: "Advances" }, { key: "overtime", label: "Overtime" }, { key: "bonus", label: "Bonus" }, { key: "about", label: "Profile and history" }]} />
      {tab === "salary" && (
        <Card flush>
          <Table heads={["Month", "ID", { label: "Basic", right: true }, { label: "Overtime", right: true }, { label: "Allowance + bonus", right: true }, { label: "Deduction", right: true }, { label: "Payable", right: true }, { label: "Paid", right: true }, { label: "From advance", right: true }, { label: "Due", right: true }, "Status", ""]} empty={e.salaries.length + e.opening.length === 0 ? <Empty>No salary month yet.</Empty> : undefined}>
            {e.salaries.map((s: any) => <tr key={s.id} className={s.status === "void" ? "text-slate-400 line-through" : ""}><td className={`${td} whitespace-nowrap font-semibold`}>{monthText(s.month, true)}<span className="block text-xs font-normal text-slate-500">{s.days}/{s.month_days} days</span></td><td className={td}>{link(s)}</td><td className={tdn}>{tk(s.basic)}</td><td className={tdn}>{s.overtime ? tk(s.overtime) : "—"}</td><td className={tdn}>{s.allowance + s.bonus ? tk(s.allowance + s.bonus) : "—"}</td><td className={tdn}>{s.deduction ? tk(s.deduction) : "—"}</td><td className={`${tdn} font-semibold`}>{tk(s.total)}</td><td className={tdn}>{tk(s.paid_cash)}{s.weeks.length > 1 && <span className="block text-xs text-slate-500">{s.weeks.length} payments</span>}</td><td className={tdn}>{s.advance_adjusted ? tk(s.advance_adjusted) : "—"}</td><td className={`${tdn} ${s.due > 0 ? "font-semibold text-rose-700" : ""}`}>{tk(s.due)}</td><td className={td}><StatusPill e={s} /></td><td className={td}><Link className={mini} href={`/expenses/entry/${s.id}?print=1`}>Slip</Link></td></tr>)}
            {e.opening.map((s: any) => <tr key={s.id} className={s.status === "void" ? "text-slate-400 line-through" : ""}><td className={td}>Before this system</td><td className={td}>{link(s)}</td><td colSpan={4} className={`${td} text-xs text-slate-500`}>Opening salary due</td><td className={`${tdn} font-semibold`}>{tk(s.total)}</td><td className={tdn}>{tk(s.settled)}</td><td className={tdn}>—</td><td className={`${tdn} ${s.due > 0 ? "font-semibold text-rose-700" : ""}`}>{tk(s.due)}</td><td className={td}><StatusPill e={s} /></td><td className={td} /></tr>)}
          </Table>
        </Card>
      )}
      {tab === "payments" && (
        <Card flush><Table heads={["Payment", "Date", "For", "Method", { label: "Paid", right: true }, { label: "Charge", right: true }, "Note"]} empty={e.payments.length === 0 ? <Empty>Nothing paid yet.</Empty> : undefined}>
          {(e.payments as Payment[]).filter((p) => !p.opening).map((p) => <tr key={p.id} className={p.status === "void" ? "text-slate-400 line-through" : ""}><td className={td}>{payLink(p)} <PaymentState p={p} /></td><td className={`${td} whitespace-nowrap text-xs`}>{dayText(p.date)}</td><td className={td}>{p.title}</td><td className={td}>{p.method_name}</td><td className={`${tdn} font-semibold`}>{tk(p.amount)}</td><td className={tdn}>{p.charge ? tk(p.charge) : "—"}</td><td className={`${td} text-xs`}>{[p.reference, p.note].filter(Boolean).join(" · ")}</td></tr>)}
        </Table></Card>
      )}
      {tab === "advance" && (
        <Card flush><Table heads={["Payment", "Date", "Reason", { label: "Given", right: true }, "Taken back", { label: "Left", right: true }, { label: "Monthly plan", right: true }]} empty={advances.length === 0 ? <Empty>No advance.</Empty> : undefined}>
          {advances.map((p) => <tr key={p.id} className={p.status === "void" ? "text-slate-400 line-through" : ""}><td className={td}>{payLink(p)}</td><td className={`${td} whitespace-nowrap text-xs`}>{dayText(p.date)}</td><td className={td}>{p.opening ? "From before this system" : p.reason ?? p.title}</td><td className={`${tdn} font-semibold`}>{tk(p.amount)}</td><td className={`${td} text-xs`}>{(p.settlements ?? []).filter((s) => !s.voided_at && s.kind === "advance").map((s) => <span key={s.id} className="block">{tk(s.amount)} from {s.expense.name} ({dayText(s.date)})</span>)}</td><td className={`${tdn} ${p.left ? "font-semibold text-amber-700" : ""}`}>{tk(p.left)}</td><td className={tdn}>{p.monthly_adjust ? tk(p.monthly_adjust) : "—"}</td></tr>)}
        </Table></Card>
      )}
      {tab === "overtime" && (
        <Card flush><Table heads={["Date", { label: "Hours", right: true }, { label: "Rate / hour", right: true }, { label: "×", right: true }, { label: "Amount", right: true }, "Approval", "Note"]} empty={e.overtime.length === 0 ? <Empty>No overtime.</Empty> : undefined}>
          {e.overtime.map((o: any) => <tr key={o.id} className={o.status === "void" ? "text-slate-400 line-through" : ""}><td className={td}>{dayText(o.date)}</td><td className={tdn}>{num(o.hours)}</td><td className={tdn}>{tk(o.hourly_rate)}</td><td className={tdn}>{o.multiplier}</td><td className={`${tdn} font-semibold`}>{tk(o.amount)}</td><td className={td}>{o.status === "void" ? "Cancelled" : o.approval === "approved" ? <Pill tone="green">Approved</Pill> : o.approval === "rejected" ? <Pill tone="red">Rejected</Pill> : <Pill tone="blue">Waiting</Pill>}</td><td className={`${td} text-xs`}>{o.note ?? ""}</td></tr>)}
        </Table></Card>
      )}
      {tab === "bonus" && (
        <Card flush><Table heads={["ID", "Bonus", "Date", { label: "Amount", right: true }, { label: "Paid", right: true }, { label: "Due", right: true }, "Status"]} empty={e.bonuses.length === 0 ? <Empty>No bonus.</Empty> : undefined}>
          {e.bonuses.map((b: any) => <tr key={b.id} className={b.status === "void" ? "text-slate-400 line-through" : ""}><td className={td}>{link(b)}</td><td className={td}>{b.name}</td><td className={td}>{dayText(b.date)}</td><td className={`${tdn} font-semibold`}>{tk(b.total)}</td><td className={tdn}>{tk(b.settled)}</td><td className={tdn}>{tk(b.due)}</td><td className={td}><StatusPill e={b} /></td></tr>)}
        </Table></Card>
      )}
      {tab === "about" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Profile"><dl className="grid grid-cols-2 gap-3 text-sm">{([["Employee ID", e.emp_no], ["Phone", e.phone], ["Address", e.address], ["Location", <PlaceTag key="l" type={e.location_type} name={e.location_name} />], ["Joined", dayText(e.joining_date)], ["Salary counted from", monthText(e.payroll_start)], ["Overtime", e.ot_eligible ? (e.ot_rate ? `${tk(e.ot_rate)} an hour` : "Yes, rate from the salary") : "No"], ["Note", e.note]] as [string, React.ReactNode][]).map(([k, v]) => <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="font-medium">{v || "—"}</dd></div>)}</dl></Card>
          <Card title="Salary history"><ul className="divide-y divide-slate-100 text-sm">{[...e.revisions].reverse().map((r: any) => <li key={r.id} className="flex justify-between gap-3 py-2"><span>From {dayText(r.effective_from)}<span className="block text-xs text-slate-500">{[r.note, r.created_by].filter(Boolean).join(" · ")}</span></span><b className="tabular-nums">{tk(r.monthly_salary)}</b></li>)}</ul></Card>
          <Card title="Papers" sub="ID card, contract, slips"><SlipGallery files={e.attachments.filter((f: any) => f.id !== e.photo_id)} entity="employee" entityId={e.id} canEdit onChange={reload} /></Card>
          <Card title="Change history"><HistoryList rows={e.history} /></Card>
        </div>
      )}
      {form === "edit" && <EmployeeForm setup={setup} initial={e} onClose={() => setForm(null)} onSaved={saved} />}
      {form === "salary" && <SalaryForm employee={e} onClose={() => setForm(null)} onSaved={saved} />}
      {form === "leave" && <LeaveForm employee={e} onClose={() => setForm(null)} onSaved={saved} />}
      {payment && <PaymentModal id={payment} setup={setup} can={can} onClose={() => setPayment(null)} onChanged={reload} />}
    </Page>
  );
}
