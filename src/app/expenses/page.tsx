"use client";

import Link from "next/link";
import { useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { WithSetup } from "@/components/expenses/frame";
import { Card, Empty, ErrorBox, Page, Skeleton, Stat, headBtn, headPrimary } from "@/components/expenses/ui";
import { dayText, thisMonth, tk, useLoad } from "@/lib/expenses";

type Dash = {
  today: string; month: string; label: string; payroll_hidden: boolean;
  totals: { today: number; month: number; year: number; year_label: string; cash_today: number };
  heads: { key: string; label: string; cls: string; amount: number }[];
  close: {
    classes: Record<string, number>; total_incurred: number; salary: { incurred: number; paid: number; due: number }; bonus: { incurred: number; paid: number; due: number };
    advance: { given: number; adjusted: number; supplier_given: number }; cash: { current: number; previous: number; supplier_advance: number; employee_advance: number; charges: number; total: number };
    dues: { previous: number; previous_settled: number; current: number; total: number };
  };
  places: { type: string; bills: number; people: number; material: number; machine: number; transport: number; total: number }[];
  trend: { month: string; label: string; incurred: number; cash: number; material: number; operating: number; machine: number }[];
  charges: { today: number; month: number; year: number; by_method: { name: string; amount: number }[] };
  supplier_due: number; top_dues: { id: string; name: string; due: number }[]; employee_due: number; total_due: number;
  advance: { employees: number; suppliers: number }; pending: { entries: { id: string; expense_no: string; name: string; total: number; date: string; created_by: string }[]; overtime: number };
};

const COLOR = { material: "#b45309", operating: "#0f766e", machine: "#64748b", cash: "#0f172a", people: "#0369a1", transport: "#7c3aed" };
const short = (n: number) => (Math.abs(n) >= 1e7 ? `${(n / 1e7).toFixed(1)}cr` : Math.abs(n) >= 1e5 ? `${(n / 1e5).toFixed(1)}L` : Math.abs(n) >= 1000 ? `${Math.round(n / 1000)}k` : String(Math.round(n)));

export default function ExpenseDashboardPage() {
  const [month, setMonth] = useState(thisMonth());
  const { data: d, error, busy } = useLoad<Dash>(`/dashboard?month=${month}`);
  return (
    <WithSetup title="Expense Dashboard">
      {({ can }) => (
        <Page title="Expense Dashboard" sub={d ? `${d.label}${busy ? " · updating…" : ""}` : undefined}
          actions={<>
            <input type="month" aria-label="Month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm font-semibold text-white [color-scheme:dark]" />
            {can("payroll") && <Link href={`/expenses/reports/monthly?month=${month}`} className={headBtn}>Monthly sheet</Link>}
            {can("add") && <><Link href="/expenses/purchases/new" className={headBtn}>+ Purchase</Link><Link href="/expenses/new" className={headPrimary}>+ Add expense</Link></>}
          </>}>
          {error && <ErrorBox>{error}</ErrorBox>}
          {!d && !error && <Skeleton rows={8} />}
          {d && <Body d={d} month={month} canPayroll={can("payroll")} />}
        </Page>
      )}
    </WithSetup>
  );
}

function Body({ d, month, canPayroll }: { d: Dash; month: string; canPayroll: boolean }) {
  const c = d.close;
  const top = Math.max(1, ...d.heads.map((h) => h.amount));
  const places = d.places.filter((p) => p.type !== "other" || p.total > 0);
  const widest = Math.max(1, ...places.map((p) => p.total));
  const waiting = d.pending.entries.length + d.pending.overtime;
  const last = String(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate());
  return (
    <>
      {waiting > 0 && (
        <div className="rounded-2xl border border-sky-200 bg-sky-50 px-5 py-4 text-sm text-sky-950">
          <p className="font-semibold">Waiting for approval — not in any total yet</p>
          <ul className="mt-2 space-y-1">
            {d.pending.entries.map((e) => <li key={e.id}><Link href={`/expenses/entry/${e.id}`} className="font-semibold underline">{e.expense_no}</Link> {e.name} · {tk(e.total)} · {dayText(e.date)} · {e.created_by}</li>)}
            {d.pending.overtime > 0 && <li><Link href="/expenses/overtime" className="font-semibold underline">{d.pending.overtime} overtime entr{d.pending.overtime === 1 ? "y" : "ies"}</Link></li>}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat tone="dark" label={`Expense in ${d.label}`} value={tk(d.totals.month)} sub="Everything that became payable" />
        <Stat tone="dark" label={`Cash out in ${d.label}`} value={tk(c.cash.total)} sub={`Charges ${tk(c.cash.charges)} included`} href="/expenses/reports?type=cash_outflow" />
        <Stat label="Today's expense" value={tk(d.totals.today)} sub={`Cash out today ${tk(d.totals.cash_today)}`} />
        <Stat label={`Year ${d.totals.year_label}`} value={tk(d.totals.year)} sub="Total expense so far" />
        <Stat tone={d.total_due > 0 ? "bad" : "good"} label="Total due now" value={tk(d.total_due)} sub="Suppliers, bills and employees" href="/expenses/reports?type=due&preset=all" />
        <Stat tone={d.supplier_due > 0 ? "bad" : "good"} label="Supplier due" value={tk(d.supplier_due)} href="/expenses/supplier-payments" />
        {canPayroll && <Stat tone={c.salary.due > 0 ? "warn" : "plain"} label={`Salary due, ${d.label}`} value={tk(c.salary.due)} sub={`${tk(c.salary.paid)} paid of ${tk(c.salary.incurred)}`} href={`/expenses/salary?month=${month}`} />}
        {canPayroll && <Stat label="Employee advance outstanding" value={tk(d.advance.employees)} sub={d.advance.suppliers > 0 ? `Suppliers hold ${tk(d.advance.suppliers)} more` : undefined} href="/expenses/advances" />}
      </div>

      <div className="grid gap-5 xl:grid-cols-[3fr_2fr]">
        <Card title="Last 12 months" sub="Bars: expense by type. Line: cash that really went out.">
          <div className="h-72 xl:h-[400px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={d.trend} margin={{ top: 6, right: 6, left: -8, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={{ stroke: "#cbd5e1" }} tickFormatter={(l: string) => l.slice(0, 3)} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={short} width={48} />
                <Tooltip formatter={(v: any, name: any) => [tk(Number(v)), name]} contentStyle={{ borderRadius: 12, fontSize: 12, border: "1px solid #e2e8f0" }} />
                <Legend iconSize={9} wrapperStyle={{ fontSize: 12 }} />
                <Bar name="Raw material" dataKey="material" stackId="a" fill={COLOR.material} maxBarSize={34} />
                <Bar name="Operating" dataKey="operating" stackId="a" fill={COLOR.operating} maxBarSize={34} />
                <Bar name="Machine" dataKey="machine" stackId="a" fill={COLOR.machine} radius={[3, 3, 0, 0]} maxBarSize={34} />
                <Line name="Cash out" dataKey="cash" stroke={COLOR.cash} strokeWidth={2} dot={{ r: 2.5 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title={`Where the money went — ${d.label}`} sub="Every heading of the month">
          {d.totals.month <= 0 ? <Empty>No expense in this month yet.</Empty> : (
            <ul className="space-y-2.5">
              {[...d.heads].filter((h) => h.amount > 0).sort((a, b) => b.amount - a.amount).map((h) => (
                <li key={h.key} className="text-sm">
                  <Link href={`/expenses/reports?type=${LINK[h.key] ?? "detailed"}&preset=custom&from=${month}-01&to=${month}-${last}`} className="group block">
                    <span className="flex justify-between gap-3"><span className="text-slate-700 group-hover:underline">{h.label}</span><span className="font-semibold tabular-nums">{tk(h.amount)} <span className="ml-1 inline-block w-9 text-right text-xs font-normal text-slate-500">{Math.round((h.amount / d.totals.month) * 100)}%</span></span></span>
                    <span className="mt-1 block h-1.5 rounded-full bg-slate-100"><span className="block h-1.5 rounded-full" style={{ width: `${Math.max(1, (h.amount / top) * 100)}%`, background: h.cls === "purchase" ? COLOR.material : h.cls === "capital" ? COLOR.machine : COLOR.operating }} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Factory and showroom" sub={d.label}>
          <div className="space-y-5">
            {places.map((p) => {
              const parts = [["Bills", p.bills, COLOR.operating], ["Salary & bonus", p.people, COLOR.people], ["Raw material", p.material, COLOR.material], ["Transport", p.transport, COLOR.transport], ["Machine", p.machine, COLOR.machine]] as [string, number, string][];
              return (
                <div key={p.type}>
                  <p className="flex justify-between text-sm"><b>{p.type === "factory" ? "Factory" : p.type === "showroom" ? "Showroom" : "Other"}</b><b className="tabular-nums">{tk(p.total)}</b></p>
                  <div className="mt-1.5 flex h-4 overflow-hidden rounded bg-slate-100" style={{ width: `${Math.max(2, (p.total / widest) * 100)}%` }}>{parts.map(([k, v, bg]) => (v > 0 ? <span key={k} title={`${k}: ${tk(v)}`} style={{ width: `${(v / p.total) * 100}%`, background: bg }} /> : null))}</div>
                  <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">{parts.filter(([, v]) => v > 0).map(([k, v, bg]) => <span key={k}><span className="mr-1 inline-block h-2 w-2 rounded-sm" style={{ background: bg }} />{k} {tk(v)}</span>)}{p.total === 0 && "Nothing yet"}</p>
                </div>
              );
            })}
          </div>
        </Card>

        <Card title="Cash out, step by step" sub={`${d.label}, by payment date`}>
          <Lines rows={[["Paid for this month's entries", c.cash.current], ["Paid for dues of earlier months", c.cash.previous], ["Advance to suppliers", c.cash.supplier_advance], ["Advance to employees", c.cash.employee_advance], ["Charges on payments", c.cash.charges]]} total={["Total cash outflow", c.cash.total]} />
          <p className="mt-3 text-xs text-slate-500">An old due paid now is cash of this month, not a new expense.</p>
        </Card>

        {canPayroll && (
          <Card title="Salary, advance and bonus" sub={d.label} right={<Link href={`/expenses/salary?month=${month}`} className="text-xs font-semibold text-teal-700 hover:underline">Salary sheet</Link>}>
            <Lines rows={[["Salary incurred", c.salary.incurred], ["Salary paid", c.salary.paid], ["Salary due", c.salary.due], ["Overtime (inside the salary)", d.heads.find((h) => h.key === "overtime")?.amount ?? 0], ["Eid bonus", c.bonus.incurred], ["Advance given this month", c.advance.given], ["Advance adjusted this month", c.advance.adjusted]]} />
          </Card>
        )}

        <Card title="Transaction charges" sub="Added from every payment by themselves" right={<Link href="/expenses/reports?type=charges" className="text-xs font-semibold text-teal-700 hover:underline">Report</Link>}>
          <div className="grid grid-cols-3 gap-3 text-sm">{([["Today", d.charges.today], [d.label, d.charges.month], [d.totals.year_label, d.charges.year]] as [string, number][]).map(([k, v]) => <div key={k}><p className="text-xs text-slate-500">{k}</p><p className="font-bold tabular-nums">{tk(v)}</p></div>)}</div>
          {d.charges.by_method.length > 0 && <div className="mt-4 border-t border-slate-100 pt-3"><Lines rows={d.charges.by_method.map((m) => [m.name, m.amount])} /></div>}
        </Card>

        <Card title="Largest supplier dues" right={<Link href="/expenses/supplier-payments" className="text-xs font-semibold text-teal-700 hover:underline">All dues</Link>}>
          {d.top_dues.length === 0 ? <p className="text-sm text-slate-500">Nothing is due to any supplier.</p> : <ul className="divide-y divide-slate-100 text-sm">{d.top_dues.map((s) => <li key={s.id} className="flex justify-between py-2"><Link href={`/expenses/suppliers/${s.id}`} className="hover:underline">{s.name}</Link><b className="tabular-nums text-rose-700">{tk(s.due)}</b></li>)}</ul>}
        </Card>
      </div>
    </>
  );
}

const LINK: Record<string, string> = { raw_material: "material", factory_operating: "factory", showroom_operating: "showroom", salary: "salary", overtime: "overtime", bonus: "bonus", machine_purchase: "capital", machine_rent: "machine", transport: "transport", charges: "charges" };

function Lines({ rows, total }: { rows: [string, number][]; total?: [string, number] }) {
  return (
    <dl className="space-y-1.5 text-sm">
      {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-slate-600">{k}</dt><dd className="font-semibold tabular-nums">{tk(v)}</dd></div>)}
      {total && <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 font-bold"><dt>{total[0]}</dt><dd className="tabular-nums">{tk(total[1])}</dd></div>}
    </dl>
  );
}

