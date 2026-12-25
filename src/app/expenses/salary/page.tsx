"use client";

import Link from "next/link";
import { use, useState } from "react";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { PaymentModal } from "@/components/expenses/pay";
import { PayRun } from "@/components/expenses/payrun";
import { PrintStyle, SheetFoot, SheetHead, Signatures, printAs } from "@/components/expenses/print";
import { Card, Empty, ErrorBox, Field, Menu, Modal, NumInput, Page, SaveNotice, Skeleton, Stat, StatusPill, Table, Tabs, btn, field, headBtn, headPrimary, mini, primary, small, td, tdn } from "@/components/expenses/ui";
import { api, dayText, num, query, shiftMonth, thisMonth, tk, today, useLoad, useSave } from "@/lib/expenses";

type Row = {
  id: string; expense_no: string; status: string; location_type: string; monthly_salary: number; days: number; month_days: number; basic: number; overtime: number; ot_hours: number; allowance: number; bonus: number; deduction: number; adjust_note: string | null;
  total: number; weeks: { settlement_id: string; payment_id: string; payment_no: string; week_no: number | null; date: string; amount: number; method: string }[]; paid_cash: number; advance_adjusted: number; settled: number; due: number; pay_status: string;
  employee: { id: string; emp_no: string; name: string; designation: string | null; weekly_amount: number; salary_type: string }; advance_balance: number; suggested_adjust: number;
};
type Sheet = { month: string; label: string; rows: Row[]; totals: Record<string, number> };

export default function SalaryPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month } = use(searchParams);
  return <WithSetup title="Salary Management" need="payroll">{(kit) => <Salary {...kit} start={month && /^\d{4}-\d{2}$/.test(month) ? month : thisMonth()} />}</WithSetup>;
}

function Salary({ setup, can, start }: Kit & { start: string }) {
  const [month, setMonth] = useState(start);
  const [place, setPlace] = useState<"" | "factory" | "showroom">("");
  const { data: d, error, reload } = useLoad<Sheet>(`/payroll/salary${query({ month, location_type: place })}`);
  const [run, setRun] = useState<null | "weekly" | "final" | Row>(null);
  const [adjust, setAdjust] = useState<Row | null>(null);
  const [back, setBack] = useState(false);
  const [payment, setPayment] = useState<string | null>(null);
  const rows = d?.rows ?? [];
  const open = rows.filter((r) => r.due > 0);
  // The next week nobody was paid for yet; on a new month, week 1.
  const week = Math.min(6, Math.max(0, ...rows.flatMap((r) => r.weeks.map((w) => w.week_no ?? 0))) + 1);
  const label = d?.label ?? "";
  const list = typeof run === "object" && run ? [run] : run === "weekly" ? open.filter((r) => r.employee.salary_type === "weekly") : open;
  return (
    <>
      <PrintStyle landscape />
      <Page wide title="Salary Management" sub="One salary per employee per month. Weekly payments and advance adjustments are part of it, never on top."
        actions={<>
          {can("pay") && open.some((r) => r.employee.salary_type === "weekly") && <button type="button" className={headPrimary} onClick={() => setRun("weekly")}>Pay this week</button>}
          {can("pay") && open.length > 0 && <button type="button" className={headBtn} onClick={() => setRun("final")}>Pay the rest of the month</button>}
          {rows.some((r) => r.advance_balance > 0 && r.due > 0) && <button type="button" className={headBtn} onClick={() => setBack(true)}>Take back advances</button>}
          <button type="button" className={headBtn} onClick={() => printAs(`RIZZ-salary-${month}`)}>Print sheet</button>
        </>}>
        <div className="space-y-5 print:hidden">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5"><button type="button" className={mini} aria-label="Month before" onClick={() => setMonth(shiftMonth(month, -1))}>←</button><input type="month" aria-label="Month" className={small} value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} /><button type="button" className={mini} aria-label="Month after" disabled={month >= thisMonth()} onClick={() => setMonth(shiftMonth(month, 1))}>→</button></div>
            <Tabs value={place} onChange={setPlace} items={[{ key: "", label: "Everyone" }, { key: "factory", label: "Factory" }, { key: "showroom", label: "Showroom" }]} />
          </div>
          {error && <ErrorBox>{error}</ErrorBox>}
          {!d && !error && <Skeleton rows={7} />}
          {d && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5"><Stat label={`Payable, ${label}`} value={tk(d.totals.total)} sub={d.totals.overtime ? `with ${tk(d.totals.overtime)} overtime` : undefined} /><Stat label="Paid in cash" value={tk(d.totals.paid_cash)} /><Stat label="Adjusted from advance" value={tk(d.totals.advance_adjusted)} /><Stat label="Still due" tone={d.totals.due > 0 ? "bad" : "good"} value={tk(d.totals.due)} /><Stat label="Advance still out" value={tk(d.totals.advance_balance)} /></div>
              <Card flush>
                <Table tight heads={["Employee", { label: "Basic", right: true }, { label: "Overtime", right: true }, { label: "Allowance, bonus", right: true }, { label: "Deduction", right: true }, { label: "Payable", right: true }, "Paid", { label: "From advance", right: true }, { label: "Due", right: true }, "Status", ""]}
                  empty={rows.length === 0 ? <Empty action={<Link href="/expenses/employees" className={btn}>Employee Management</Link>}>No employee has a salary in {label}.</Empty> : undefined}>
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className={td}><Link href={`/expenses/employees/${r.employee.id}`} className="font-semibold text-teal-800 hover:underline">{r.employee.name}</Link><span className="block text-xs text-slate-500">{[r.employee.emp_no, r.employee.designation].filter(Boolean).join(" · ")}</span></td>
                      <td className={tdn}>{tk(r.basic)}{r.days !== r.month_days && <span className="block text-xs text-amber-700">{r.days} of {r.month_days} days</span>}</td>
                      <td className={tdn}>{r.overtime ? <>{tk(r.overtime)}<span className="block text-xs text-slate-500">{num(r.ot_hours)} h</span></> : "—"}</td>
                      <td className={tdn}>{r.allowance || r.bonus ? <>{tk(r.allowance + r.bonus)}{r.allowance > 0 && r.bonus > 0 && <span className="block text-xs text-slate-500">{tk(r.allowance)} + {tk(r.bonus)}</span>}</> : "—"}</td><td className={tdn}>{r.deduction ? tk(r.deduction) : "—"}</td>
                      <td className={`${tdn} font-bold`}>{tk(r.total)}</td>
                      <td className={`${td} min-w-[150px]`}>{r.weeks.length === 0 ? <span className="text-xs text-slate-400">Nothing yet</span> : <><b className="tabular-nums">{tk(r.paid_cash)}</b><span className="block text-xs text-slate-500">{r.weeks.map((w) => <button key={w.settlement_id} type="button" title={`${w.payment_no}, ${dayText(w.date)}, ${w.method}`} onClick={() => setPayment(w.payment_id)} className="mr-2 hover:underline">{w.week_no ? `W${w.week_no}` : dayText(w.date).slice(0, 6)} {tk(w.amount)}</button>)}</span></>}</td>
                      <td className={tdn}>{r.advance_adjusted ? tk(r.advance_adjusted) : "—"}{r.advance_balance > 0 && <span className="block text-xs text-amber-700">{tk(r.advance_balance)} still out</span>}</td>
                      <td className={`${tdn} ${r.due > 0 ? "font-bold text-rose-700" : ""}`}>{tk(r.due)}</td>
                      <td className={td}><StatusPill e={r} /></td>
                      <td className={`${td} whitespace-nowrap text-right`}><span className="inline-flex gap-1.5">{can("pay") && r.due > 0 && <button type="button" className={`${mini} border-teal-300 bg-teal-50 text-teal-800`} onClick={() => setRun(r)}>Pay</button>}<Menu items={[{ label: "Allowance / deduction", onClick: () => setAdjust(r) }, { label: "Salary slip", href: `/expenses/entry/${r.id}?print=1` }, { label: "How it was worked out", href: `/expenses/entry/${r.id}` }, { label: "Employee profile", href: `/expenses/employees/${r.employee.id}` }]} /></span></td>
                    </tr>
                  ))}
                </Table>
              </Card>
              {month === thisMonth() && rows.length > 0 && <p className="text-xs text-slate-500">{label} is counted for the whole month. When a new month starts, everyone gets a new salary entry by itself.</p>}
            </>
          )}
        </div>
        {d && <SheetPaper d={d} by={setup.me.name} company={setup.company} />}
      </Page>
      {run && <PayRun title={typeof run === "object" ? `Pay ${run.employee.name}` : run === "weekly" ? `Weekly payment — ${label}` : `Pay the rest — ${label}`} sub="This is part of the monthly salary." week={run === "final" ? undefined : week} setup={setup} extraLabel="Keep the extra as an advance."
        rows={list.map((r) => ({ id: r.employee.id, name: r.employee.name, sub: r.advance_balance > 0 ? `advance ${tk(r.advance_balance)}` : r.employee.designation ?? undefined, due: r.due, amount: run !== "final" && r.employee.salary_type === "weekly" && r.employee.weekly_amount ? Math.min(r.employee.weekly_amount, r.due) : r.due }))}
        onClose={() => setRun(null)} onSend={async (x) => { await api("/payroll/salary/pay", "POST", { ...x, month, rows: x.rows.map(({ id, ...r }) => ({ employee_id: id, ...r })) }); setRun(null); void reload(); }} />}
      {adjust && <AdjustModal r={adjust} label={label} onClose={() => setAdjust(null)} onDone={() => { setAdjust(null); void reload(); }} />}
      {back && <TakeBack rows={rows.filter((r) => r.advance_balance > 0 && r.due > 0)} month={month} label={label} onClose={() => setBack(false)} onDone={() => { setBack(false); void reload(); }} />}
      {payment && <PaymentModal id={payment} setup={setup} can={can} onClose={() => setPayment(null)} onChanged={reload} />}
    </>
  );
}

function AdjustModal({ r, label, onClose, onDone }: { r: Row; label: string; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ allowance: String(r.allowance || ""), bonus: String(r.bonus || ""), deduction: String(r.deduction || ""), adjust_note: r.adjust_note ?? "" });
  const save = useSave();
  const total = Math.max(0, Math.round((r.basic + r.overtime + Number(f.allowance || 0) + Number(f.bonus || 0) - Number(f.deduction || 0)) * 100) / 100);
  return (
    <Modal title={`${r.employee.name} — ${label}`} sub="Overtime comes from Overtime Management. Eid bonus has its own page." onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-3"><Field label="Allowance"><NumInput autoFocus value={f.allowance} onChange={(v) => setF({ ...f, allowance: v })} placeholder="0" /></Field><Field label="Bonus"><NumInput value={f.bonus} onChange={(v) => setF({ ...f, bonus: v })} placeholder="0" /></Field><Field label="Other deduction"><NumInput value={f.deduction} onChange={(v) => setF({ ...f, deduction: v })} placeholder="0" /></Field><Field label="Reason" className="sm:col-span-3"><input className={field} value={f.adjust_note} onChange={(e) => setF({ ...f, adjust_note: e.target.value })} /></Field></div>
      <p className="text-sm text-slate-600">Basic {tk(r.basic)} + overtime {tk(r.overtime)} → payable <b className="tabular-nums text-slate-900">{tk(total)}</b>, due <b className="tabular-nums text-slate-900">{tk(Math.max(0, total - r.settled))}</b></p>
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy} onClick={() => save.run(async () => { await api(`/payroll/salary/${r.id}`, "PATCH", { allowance: f.allowance || 0, bonus: f.bonus || 0, deduction: f.deduction || 0, adjust_note: f.adjust_note }); onDone(); })}>Save</button></div>
    </Modal>
  );
}

function TakeBack({ rows, month, label, onClose, onDone }: { rows: Row[]; month: string; label: string; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState<Record<string, string>>(Object.fromEntries(rows.map((r) => [r.employee.id, r.suggested_adjust ? String(r.suggested_adjust) : ""])));
  const [date, setDate] = useState(today());
  const save = useSave();
  const total = Object.values(amount).reduce((t, v) => t + (Number(v) || 0), 0);
  return (
    <Modal title={`Take back advances from ${label}`} sub="Lowers the salary due and the advance. No cash moves and no new expense is made." onClose={onClose} width="max-w-2xl">
      <Field label="Date" className="w-44"><input type="date" className={field} value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Field>
      <Table heads={["Employee", { label: "Advance out", right: true }, { label: "Salary due", right: true }, { label: "Take back", right: true }]}>
        {rows.map((r) => <tr key={r.id}><td className={td}><b>{r.employee.name}</b></td><td className={tdn}>{tk(r.advance_balance)}</td><td className={tdn}>{tk(r.due)}</td><td className={tdn}><NumInput className={`${small} w-28 text-right`} label={`Take back from ${r.employee.name}`} value={amount[r.employee.id] ?? ""} onChange={(v) => setAmount({ ...amount, [r.employee.id]: v })} placeholder="0" /></td></tr>)}
      </Table>
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || total <= 0} onClick={() => save.run(async () => { await api("/payroll/advances/adjust", "POST", { month, date, rows: Object.entries(amount).map(([employee_id, a]) => ({ employee_id, amount: a || 0 })) }); onDone(); })}>Adjust {tk(total)}</button></div>
    </Modal>
  );
}

function SheetPaper({ d, by, company }: { d: Sheet; by: string; company: Kit["setup"]["company"] }) {
  const c = "border-b border-slate-300 px-1.5 py-1 align-top"; const n = `${c} text-right tabular-nums`;
  const heads: [string, boolean][] = [["#", false], ["Employee", false], ["Days", false], ["Basic", true], ["Overtime", true], ["Allowance", true], ["Bonus", true], ["Deduction", true], ["Payable", true], ["Weekly / paid", true], ["Advance adj.", true], ["Due", true], ["Signature", false]];
  return (
    <div className="sheet hidden text-[10px] print:block">
      <SheetHead title="Salary Sheet" company={company} lines={[<b key="m">{d.label}</b>, `${d.rows.length} employees`]} />
      <table className="mt-3 w-full border-collapse"><thead><tr className="bg-slate-900 text-white">{heads.map(([h, r]) => <th key={h} className={`px-1.5 py-1 ${r ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
        <tbody>
          {d.rows.map((r, i) => <tr key={r.id}><td className={c}>{i + 1}</td><td className={c}><b>{r.employee.name}</b><br /><span className="text-[8px] text-slate-500">{[r.employee.emp_no, r.employee.designation].filter(Boolean).join(" · ")}</span></td><td className={c}>{r.days}/{r.month_days}</td><td className={n}>{tk(r.basic)}</td><td className={n}>{tk(r.overtime)}</td><td className={n}>{tk(r.allowance)}</td><td className={n}>{tk(r.bonus)}</td><td className={n}>{tk(r.deduction)}</td><td className={`${n} font-bold`}>{tk(r.total)}</td><td className={n}>{tk(r.paid_cash)}{r.weeks.length > 1 && <span className="block text-[8px] text-slate-500">{r.weeks.map((w) => tk(w.amount)).join(" + ")}</span>}</td><td className={n}>{tk(r.advance_adjusted)}</td><td className={`${n} font-bold`}>{tk(r.due)}</td><td className={`${c} w-28`} /></tr>)}
          <tr className="font-bold"><td className={c} /><td className={c}>Total</td><td className={c} />{(["basic", "overtime", "allowance", "bonus", "deduction", "total", "paid_cash", "advance_adjusted", "due"] as const).map((k) => <td key={k} className={n}>{tk(d.totals[k])}</td>)}<td className={c} /></tr>
        </tbody></table>
      <Signatures names={["Prepared by", "Checked by", "Authorized by — RIZZ Leather"]} />
      <SheetFoot by={by} at={new Date().toISOString()} />
    </div>
  );
}
